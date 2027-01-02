import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { and, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import {
  createDocumentSchema,
  hasMinRole,
  updateDocumentSchema,
  updateShareSchema,
  upsertMemberSchema,
  type DocumentDetailDTO,
  type DocumentMemberDTO,
  type DocumentSummaryDTO,
  type EffectiveRole,
  type LinkPermission,
  type MemberRole,
  type WorkspaceRef,
  duplicateDocumentTitle,
  isOrganizationAdmin,
  systemString,
  untitledDocumentTitle,
  createSeedDiagram,
  diagramTypeOrDefault,
  getDiagramTypeSpec,
  isDiagramType,
  type DiagramType,
} from '@looma/shared';
import { resolveActor } from '../auth/index.js';
import { localeFromRequest } from '../i18n/locale.js';
import {
  createDemoDiagramState,
  createDiagramState,
} from '../collab/crdt-helpers.js';
import {
  broadcastRoomEvent,
  enforceRoomPermissions,
  getLiveOrStoredCrdtState,
} from '../collab/hocuspocus.js';
import { getDb } from '../db/index.js';
import {
  commentMessages,
  commentThreads,
  documentMembers,
  documents,
  users,
} from '../db/schema.js';
import { getDocumentAccess } from '../services/permissions.js';
import {
  BillingError,
  assertQuotaAvailable,
  billingSubjectForWorkspace,
  recordQuotaUsage,
} from '../services/billing.js';
import {
  getActiveMembership,
  resolveWorkspaceForActor,
} from '../services/organizations.js';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

async function purgeExpiredTrash(): Promise<void> {
  const db = getDb();
  const cutoff = new Date(Date.now() - THIRTY_DAYS_MS);
  await db
    .delete(documents)
    .where(and(isNotNull(documents.deletedAt), sql`${documents.deletedAt} < ${cutoff}`));
}

async function seedWelcomeDocumentIfFirstTime(
  userId: string,
  userName: string,
  locale: ReturnType<typeof localeFromRequest>,
): Promise<void> {
  const db = getDb();
  const existing = await db
    .select({ id: documents.id })
    .from(documents)
    .where(
      and(
        eq(documents.ownerId, userId),
        eq(documents.workspaceType, 'personal'),
        eq(documents.workspaceId, userId),
      ),
    )
    .limit(1);

  if (existing.length > 0) return;

  const docId = crypto.randomUUID();
  const { crdtState, thumbnailSvg } = createDemoDiagramState(locale);
  await db.insert(documents).values({
    id: docId,
    title: systemString(locale, 'demoWelcomeTitle'),
    ownerId: userId,
    diagramType: 'flowchart',
    workspaceType: 'personal',
    workspaceId: userId,
    linkToken: nanoid(16),
    linkPermission: 'editor',
    allowGuest: true,
    crdtState,
    thumbnailSvg,
  });

  // Seed one helpful anchored comment so users immediately see commenting in action
  const threadId = crypto.randomUUID();
  await db.insert(commentThreads).values({
    id: threadId,
    docId,
    seqNo: 1,
    anchorType: 'node',
    targetNodeId: 'demo-decision',
    anchorX: 500,
    anchorY: 320,
    status: 'open',
  });
  await db.insert(commentMessages).values({
    id: crypto.randomUUID(),
    threadId,
    authorId: userId,
    authorName: userName,
    authorColor: '#2563EB',
    content: systemString(locale, 'demoWelcomeComment'),
    mentions: [],
  });
}

export async function registerDocumentRoutes(app: FastifyInstance): Promise<void> {
  // List workspace documents
  app.get('/api/documents', async (req, reply) => {
    const actor = await resolveActor(req);
    if (!actor || actor.type !== 'user') {
      return reply.code(401).send({
        error: { code: 'AUTH_REQUIRED', message: '请先登录以查看个人工作台' },
      });
    }

    await purgeExpiredTrash().catch(() => {});
    await seedWelcomeDocumentIfFirstTime(
      actor.id,
      actor.name,
      localeFromRequest(req),
    ).catch(() => {});

    const query = req.query as {
      tab?: string;
      q?: string;
      workspaceType?: string;
      workspaceId?: string;
    };
    const tab = query.tab || 'all';
    const keyword = (query.q || '').trim().toLowerCase();
    let workspace: WorkspaceRef;
    try {
      workspace = await resolveWorkspaceForActor(
        actor.id,
        query.workspaceType,
        query.workspaceId,
      );
    } catch (err) {
      if (err instanceof BillingError) {
        return reply.code(err.status).send({
          error: { code: err.code, message: err.message },
        });
      }
      throw err;
    }
    const db = getDb();
    const workspaceFilter = and(
      eq(documents.workspaceType, workspace.type),
      eq(documents.workspaceId, workspace.id),
    );
    const membership =
      workspace.type === 'organization'
        ? await getActiveMembership(workspace.id, actor.id)
        : null;
    const canManageOrgTrash = isOrganizationAdmin(
      membership?.role === 'owner' || membership?.role === 'admin'
        ? membership.role
        : null,
    );

    const memberRows = await db
      .select({ docId: documentMembers.docId, role: documentMembers.role })
      .from(documentMembers)
      .where(eq(documentMembers.userId, actor.id));
    const sharedDocIds = memberRows.map((m) => m.docId);
    const sharedRoleMap = new Map(
      memberRows.map((m) => [m.docId, m.role as MemberRole]),
    );

    let docRows: Array<typeof documents.$inferSelect> = [];
    if (tab === 'trash') {
      docRows = await db
        .select()
        .from(documents)
        .where(
          and(
            workspaceFilter,
            isNotNull(documents.deletedAt),
            canManageOrgTrash ? undefined : eq(documents.ownerId, actor.id),
          ),
        )
        .orderBy(desc(documents.deletedAt));
    } else if (tab === 'owned' || tab === 'mine') {
      docRows = await db
        .select()
        .from(documents)
        .where(
          and(
            workspaceFilter,
            eq(documents.ownerId, actor.id),
            isNull(documents.deletedAt),
          ),
        )
        .orderBy(desc(documents.updatedAt));
    } else if (tab === 'shared') {
      if (sharedDocIds.length > 0) {
        docRows = await db
          .select()
          .from(documents)
          .where(
            and(
              workspaceFilter,
              inArray(documents.id, sharedDocIds),
              isNull(documents.deletedAt),
            ),
          )
          .orderBy(desc(documents.updatedAt));
      }
    } else if (workspace.type === 'organization') {
      docRows = await db
        .select()
        .from(documents)
        .where(and(workspaceFilter, isNull(documents.deletedAt)))
        .orderBy(desc(documents.updatedAt));
    } else {
      const owned = await db
        .select()
        .from(documents)
        .where(
          and(
            workspaceFilter,
            eq(documents.ownerId, actor.id),
            isNull(documents.deletedAt),
          ),
        );
      const shared =
        sharedDocIds.length > 0
          ? await db
              .select()
              .from(documents)
              .where(
                and(
                  workspaceFilter,
                  inArray(documents.id, sharedDocIds),
                  isNull(documents.deletedAt),
                ),
              )
          : [];
      const dedup = new Map<string, typeof documents.$inferSelect>();
      for (const r of [...owned, ...shared]) dedup.set(r.id, r);
      docRows = Array.from(dedup.values()).sort(
        (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
      );
    }

    if (keyword) {
      docRows = docRows.filter((d) =>
        d.title.toLowerCase().includes(keyword),
      );
    }

    if (docRows.length === 0) {
      return { data: [] as DocumentSummaryDTO[] };
    }

    const ownerIds = Array.from(new Set(docRows.map((d) => d.ownerId)));
    const ownerList = await db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(inArray(users.id, ownerIds));
    const ownerNameMap = new Map(ownerList.map((u) => [u.id, u.name]));

    const docIds = docRows.map((d) => d.id);
    const memberCounts = await db
      .select({
        docId: documentMembers.docId,
        cnt: sql<number>`count(*)`,
      })
      .from(documentMembers)
      .where(inArray(documentMembers.docId, docIds))
      .groupBy(documentMembers.docId);
    const countMap = new Map(memberCounts.map((c) => [c.docId, Number(c.cnt)]));

    const summaries: DocumentSummaryDTO[] = docRows.map((d) => {
      const myRole: EffectiveRole =
        d.ownerId === actor.id
          ? 'owner'
          : (sharedRoleMap.get(d.id) ?? 'viewer');
      return {
        id: d.id,
        title: d.title,
        diagramType: diagramTypeOrDefault(d.diagramType),
        ownerId: d.ownerId,
        ownerName:
          ownerNameMap.get(d.ownerId) ??
          systemString(localeFromRequest(req), 'collaborator'),
        workspaceType:
          d.workspaceType === 'organization' ? 'organization' : 'personal',
        workspaceId: d.workspaceId || d.ownerId,
        linkToken: d.linkToken,
        linkPermission: d.linkPermission as LinkPermission,
        allowGuest: d.allowGuest,
        thumbnailSvg: d.thumbnailSvg ?? null,
        collaboratorCount: 1 + (countMap.get(d.id) ?? 0),
        myRole,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
        deletedAt: d.deletedAt ? d.deletedAt.toISOString() : null,
      };
    });

    return { data: summaries };
  });

  // Create document
  app.post('/api/documents', async (req, reply) => {
    const actor = await resolveActor(req);
    if (!actor || actor.type !== 'user') {
      return reply.code(401).send({
        error: { code: 'AUTH_REQUIRED', message: '请先登录后再新建流程图' },
      });
    }

    const parsed = createDocumentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: '参数格式错误' },
      });
    }

    let workspace: WorkspaceRef;
    try {
      workspace = await resolveWorkspaceForActor(
        actor.id,
        parsed.data.workspaceType,
        parsed.data.workspaceId,
      );
      const subject = billingSubjectForWorkspace(actor.id, workspace);
      await assertQuotaAvailable(subject.subjectType, subject.subjectId, 'documents');
    } catch (err) {
      if (err instanceof BillingError) {
        return reply.code(err.status).send({
          error: { code: err.code, message: err.message },
        });
      }
      throw err;
    }

    const db = getDb();
    const id = crypto.randomUUID();
    const linkToken = nanoid(16);
    const locale = localeFromRequest(req);
    const diagramType: DiagramType = parsed.data.diagramType ?? 'flowchart';
    if (!isDiagramType(diagramType) || !getDiagramTypeSpec(diagramType).enabled) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: '参数格式错误' },
      });
    }
    const isDemo = parsed.data.template === 'registration-demo';
    if (isDemo && diagramType !== 'flowchart') {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: '示例模板仅适用于流程图' },
      });
    }
    if (parsed.data.initialDiagram) {
      const allowed = new Set(getDiagramTypeSpec(diagramType).allowedNodeKinds);
      const invalid = parsed.data.initialDiagram.nodes.some((node) => !allowed.has(node.type));
      if (invalid) {
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message: '图元类型与文档类型不匹配' },
        });
      }
    }
    const seed = createSeedDiagram(diagramType, locale);
    const seeded = parsed.data.initialDiagram
      ? createDiagramState(
          parsed.data.initialDiagram.nodes,
          parsed.data.initialDiagram.edges,
        )
      : isDemo
        ? createDemoDiagramState(locale)
        : seed.nodes.length > 0
          ? createDiagramState(seed.nodes, seed.edges)
          : null;

    await db.insert(documents).values({
      id,
      title:
        parsed.data.title ||
        (isDemo
          ? systemString(locale, 'demoDocTitle')
          : untitledDocumentTitle(locale, diagramType)),
      ownerId: actor.id,
      diagramType,
      workspaceType: workspace.type,
      workspaceId: workspace.id,
      linkToken,
      linkPermission: 'none',
      allowGuest: true,
      crdtState: seeded?.crdtState ?? null,
      thumbnailSvg: seeded?.thumbnailSvg ?? null,
    });
    await recordQuotaUsage({
      actorUserId: actor.id,
      workspace,
      metric: 'documents',
      refType: 'document',
      refId: id,
    }).catch(() => {});

    return reply.code(201).send({
      data: { id, linkToken },
    });
  });

  // Get single document metadata & effective role
  app.get('/api/documents/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const { shareToken } = req.query as { shareToken?: string };
    const actor = await resolveActor(req);
    const access = await getDocumentAccess(id, actor, shareToken);

    if (!access) {
      return reply.code(404).send({
        error: { code: 'NOT_FOUND', message: '流程图不存在' },
      });
    }
    if (access.role === 'none') {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '无权访问该流程图' },
      });
    }

    const db = getDb();
    const owner = await db.query.users.findFirst({
      where: eq(users.id, access.doc.ownerId),
      columns: { name: true },
    });

    const memberRows = await db
      .select({
        userId: documentMembers.userId,
        role: documentMembers.role,
        invitedAt: documentMembers.invitedAt,
        name: users.name,
        email: users.email,
        avatarColor: users.avatarColor,
      })
      .from(documentMembers)
      .innerJoin(users, eq(documentMembers.userId, users.id))
      .where(eq(documentMembers.docId, id));

    const members: DocumentMemberDTO[] = memberRows.map((m) => ({
      userId: m.userId,
      name: m.name,
      email: m.email ?? '',
      avatarColor: m.avatarColor,
      role: m.role as MemberRole,
      invitedAt: m.invitedAt.toISOString(),
    }));

    const detail: DocumentDetailDTO = {
      id: access.doc.id,
      title: access.doc.title,
      diagramType: diagramTypeOrDefault(access.doc.diagramType),
      ownerId: access.doc.ownerId,
      ownerName: owner?.name ?? systemString(localeFromRequest(req), 'docOwner'),
      workspaceType:
        access.doc.workspaceType === 'organization' ? 'organization' : 'personal',
      workspaceId: access.doc.workspaceId || access.doc.ownerId,
      linkToken: access.role === 'owner' ? access.doc.linkToken : shareToken || '',
      linkPermission: access.doc.linkPermission as LinkPermission,
      allowGuest: access.doc.allowGuest,
      thumbnailSvg: access.doc.thumbnailSvg ?? null,
      collaboratorCount: 1 + members.length,
      myRole: access.role,
      createdAt: access.doc.createdAt.toISOString(),
      updatedAt: access.doc.updatedAt.toISOString(),
      deletedAt: access.doc.deletedAt ? access.doc.deletedAt.toISOString() : null,
      members,
    };

    return { data: detail };
  });

  // Update title or thumbnail
  app.patch('/api/documents/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const { shareToken } = req.query as { shareToken?: string };
    const actor = await resolveActor(req);
    const access = await getDocumentAccess(id, actor, shareToken);

    if (!access) {
      return reply.code(404).send({
        error: { code: 'NOT_FOUND', message: '流程图不存在' },
      });
    }
    if (!hasMinRole(access.role, 'editor')) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '需要编辑权限才能修改文档' },
      });
    }

    const parsed = updateDocumentSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: '参数格式无效' },
      });
    }

    const updates: Partial<typeof documents.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (parsed.data.title !== undefined) {
      updates.title = parsed.data.title;
    }
    if (parsed.data.thumbnailSvg !== undefined) {
      updates.thumbnailSvg = parsed.data.thumbnailSvg;
    }

    const db = getDb();
    await db.update(documents).set(updates).where(eq(documents.id, id));

    if (parsed.data.title !== undefined) {
      broadcastRoomEvent(id, {
        type: 'document.renamed',
        title: parsed.data.title,
      });
    }

    return { data: { id, title: parsed.data.title ?? access.doc.title } };
  });

  // Duplicate document
  app.post('/api/documents/:id/duplicate', async (req, reply) => {
    const { id } = req.params as { id: string };
    const { shareToken } = req.query as { shareToken?: string };
    const actor = await resolveActor(req);
    if (!actor || actor.type !== 'user') {
      return reply.code(401).send({
        error: { code: 'AUTH_REQUIRED', message: '请先登录后再复制文档' },
      });
    }
    const access = await getDocumentAccess(id, actor, shareToken);
    if (!access || access.role === 'none') {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '无权复制该文档' },
      });
    }

    const liveState = await getLiveOrStoredCrdtState(id);
    const newId = crypto.randomUUID();
    const db = getDb();
    let workspace: WorkspaceRef = {
      type: 'personal',
      id: actor.id,
    };
    if (access.doc.workspaceType === 'organization') {
      const membership = await getActiveMembership(
        access.doc.workspaceId,
        actor.id,
      );
      if (membership) {
        workspace = { type: 'organization', id: access.doc.workspaceId };
      }
    } else if (access.doc.ownerId === actor.id) {
      workspace = { type: 'personal', id: actor.id };
    }
    await db.insert(documents).values({
      id: newId,
      title: duplicateDocumentTitle(access.doc.title, localeFromRequest(req)),
      ownerId: actor.id,
      diagramType: diagramTypeOrDefault(access.doc.diagramType),
      workspaceType: workspace.type,
      workspaceId: workspace.id,
      linkToken: nanoid(16),
      linkPermission: 'none',
      allowGuest: true,
      crdtState: liveState,
      thumbnailSvg: access.doc.thumbnailSvg,
    });
    await recordQuotaUsage({
      actorUserId: actor.id,
      workspace,
      metric: 'documents',
      refType: 'document',
      refId: newId,
    }).catch(() => {});

    return reply.code(201).send({ data: { id: newId } });
  });

  // Soft delete to trash
  app.delete('/api/documents/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const actor = await resolveActor(req);
    const access = await getDocumentAccess(id, actor);
    if (!access) {
      return reply.code(404).send({
        error: { code: 'NOT_FOUND', message: '文档不存在' },
      });
    }
    const orgAdmin =
      access.doc.workspaceType === 'organization' && actor?.type === 'user'
        ? isOrganizationAdmin(
            (await getActiveMembership(access.doc.workspaceId, actor.id))
              ?.role as 'owner' | 'admin' | 'member' | undefined,
          )
        : false;
    if (access.role !== 'owner' && !orgAdmin) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '仅文档所有者可移入回收站' },
      });
    }

    const db = getDb();
    await db
      .update(documents)
      .set({ deletedAt: new Date() })
      .where(eq(documents.id, id));
    await enforceRoomPermissions(id);
    return { data: { ok: true } };
  });

  // Restore from trash
  app.post('/api/documents/:id/restore', async (req, reply) => {
    const { id } = req.params as { id: string };
    const actor = await resolveActor(req);
    if (!actor) {
      return reply.code(401).send({
        error: { code: 'AUTH_REQUIRED', message: '请先登录' },
      });
    }
    const db = getDb();
    const doc = await db.query.documents.findFirst({
      where: eq(documents.id, id),
    });
    const orgAdmin =
      doc?.workspaceType === 'organization'
        ? isOrganizationAdmin(
            (await getActiveMembership(doc.workspaceId, actor.id))?.role as
              | 'owner'
              | 'admin'
              | 'member'
              | undefined,
          )
        : false;
    if (!doc || (doc.ownerId !== actor.id && !orgAdmin)) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '无权恢复该文档' },
      });
    }
    await db
      .update(documents)
      .set({ deletedAt: null, updatedAt: new Date() })
      .where(eq(documents.id, id));
    return { data: { ok: true } };
  });

  // Permanent delete
  app.delete('/api/documents/:id/permanent', async (req, reply) => {
    const { id } = req.params as { id: string };
    const actor = await resolveActor(req);
    if (!actor) {
      return reply.code(401).send({
        error: { code: 'AUTH_REQUIRED', message: '请先登录' },
      });
    }
    const db = getDb();
    const doc = await db.query.documents.findFirst({
      where: eq(documents.id, id),
    });
    const orgAdmin =
      doc?.workspaceType === 'organization'
        ? isOrganizationAdmin(
            (await getActiveMembership(doc.workspaceId, actor.id))?.role as
              | 'owner'
              | 'admin'
              | 'member'
              | undefined,
          )
        : false;
    if (!doc || (doc.ownerId !== actor.id && !orgAdmin)) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '无权永久删除该文档' },
      });
    }
    await db.delete(documents).where(eq(documents.id, id));
    return { data: { ok: true } };
  });

  // Share settings (owner only)
  app.get('/api/documents/:id/share', async (req, reply) => {
    const { id } = req.params as { id: string };
    const actor = await resolveActor(req);
    const access = await getDocumentAccess(id, actor);
    if (!access || access.role !== 'owner') {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '仅文档所有者可管理分享设置' },
      });
    }

    const db = getDb();
    const memberRows = await db
      .select({
        userId: documentMembers.userId,
        role: documentMembers.role,
        invitedAt: documentMembers.invitedAt,
        name: users.name,
        email: users.email,
        avatarColor: users.avatarColor,
      })
      .from(documentMembers)
      .innerJoin(users, eq(documentMembers.userId, users.id))
      .where(eq(documentMembers.docId, id));

    return {
      data: {
        linkToken: access.doc.linkToken,
        linkPermission: access.doc.linkPermission,
        allowGuest: access.doc.allowGuest,
        members: memberRows.map((m) => ({
          userId: m.userId,
          name: m.name,
          email: m.email ?? '',
          avatarColor: m.avatarColor,
          role: m.role,
          invitedAt: m.invitedAt.toISOString(),
        })),
      },
    };
  });

  app.patch('/api/documents/:id/share', async (req, reply) => {
    const { id } = req.params as { id: string };
    const actor = await resolveActor(req);
    const access = await getDocumentAccess(id, actor);
    if (!access || access.role !== 'owner') {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '仅文档所有者可修改分享权限' },
      });
    }

    const parsed = updateShareSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: '分享配置参数无效' },
      });
    }

    const updates: Partial<typeof documents.$inferInsert> = {};
    if (parsed.data.linkPermission !== undefined) {
      updates.linkPermission = parsed.data.linkPermission;
    }
    if (parsed.data.allowGuest !== undefined) {
      updates.allowGuest = parsed.data.allowGuest;
    }
    if (parsed.data.regenerateToken) {
      updates.linkToken = nanoid(16);
    }

    const db = getDb();
    if (Object.keys(updates).length > 0) {
      await db.update(documents).set(updates).where(eq(documents.id, id));
    }
    await enforceRoomPermissions(id);

    const updated = await db.query.documents.findFirst({
      where: eq(documents.id, id),
    });
    return {
      data: {
        linkToken: updated!.linkToken,
        linkPermission: updated!.linkPermission,
        allowGuest: updated!.allowGuest,
      },
    };
  });

  app.post('/api/documents/:id/members', async (req, reply) => {
    const { id } = req.params as { id: string };
    const actor = await resolveActor(req);
    const access = await getDocumentAccess(id, actor);
    if (!access || access.role !== 'owner') {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '仅文档所有者可邀请成员' },
      });
    }

    const parsed = upsertMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || '邮箱或角色格式错误',
        },
      });
    }

    const db = getDb();
    const targetUser = await db.query.users.findFirst({
      where: eq(users.email, parsed.data.email.trim().toLowerCase()),
    });
    if (!targetUser) {
      return reply.code(404).send({
        error: {
          code: 'USER_NOT_FOUND',
          message: '未找到该邮箱对应的已注册用户，可直接开启链接分享邀请',
        },
      });
    }
    if (targetUser.id === access.doc.ownerId) {
      return reply.code(400).send({
        error: { code: 'OWNER_SELF', message: '该用户已是文档所有者' },
      });
    }

    await db
      .insert(documentMembers)
      .values({
        docId: id,
        userId: targetUser.id,
        role: parsed.data.role,
      })
      .onDuplicateKeyUpdate({ set: { role: parsed.data.role } });

    await enforceRoomPermissions(id);
    return {
      data: {
        userId: targetUser.id,
        name: targetUser.name,
        email: targetUser.email ?? '',
        avatarColor: targetUser.avatarColor,
        role: parsed.data.role,
      },
    };
  });

  app.delete('/api/documents/:id/members/:userId', async (req, reply) => {
    const { id, userId } = req.params as { id: string; userId: string };
    const actor = await resolveActor(req);
    const access = await getDocumentAccess(id, actor);
    if (!access || access.role !== 'owner') {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '仅文档所有者可移除协作者' },
      });
    }

    const db = getDb();
    await db
      .delete(documentMembers)
      .where(
        and(eq(documentMembers.docId, id), eq(documentMembers.userId, userId)),
      );
    await enforceRoomPermissions(id);
    return { data: { ok: true } };
  });
}
