import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { and, desc, eq } from 'drizzle-orm';
import * as Y from 'yjs';
import {
  createSnapshotSchema,
  hasMinRole,
  serializeDiagramToSvg,
  type VersionSnapshotDTO,
} from '@looma/shared';
import { resolveActor } from '../auth/index.js';
import { localeFromRequest } from '../i18n/locale.js';
import { readDiagramFromYDoc } from '../collab/crdt-helpers.js';
import {
  getLiveOrStoredCrdtState,
  restoreVersionToLiveRoom,
} from '../collab/hocuspocus.js';
import { getDb } from '../db/index.js';
import { versionSnapshots } from '../db/schema.js';
import { getDocumentAccess } from '../services/permissions.js';

export async function registerVersionRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/documents/:id/versions', async (req, reply) => {
    const { id } = req.params as { id: string };
    const { shareToken } = req.query as { shareToken?: string };
    const actor = await resolveActor(req);
    const access = await getDocumentAccess(id, actor, shareToken);

    if (!access || access.role === 'none') {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '无权查看历史版本' },
      });
    }

    const db = getDb();
    const rows = await db
      .select({
        id: versionSnapshots.id,
        docId: versionSnapshots.docId,
        label: versionSnapshots.label,
        isAuto: versionSnapshots.isAuto,
        createdBy: versionSnapshots.createdBy,
        createdByName: versionSnapshots.createdByName,
        createdAt: versionSnapshots.createdAt,
      })
      .from(versionSnapshots)
      .where(eq(versionSnapshots.docId, id))
      .orderBy(desc(versionSnapshots.createdAt))
      .limit(80);

    const list: VersionSnapshotDTO[] = rows.map((r) => ({
      id: r.id,
      docId: r.docId,
      label: r.label,
      isAuto: r.isAuto,
      createdBy: r.createdBy ?? null,
      createdByName: r.createdByName,
      createdAt: r.createdAt.toISOString(),
    }));
    return { data: list };
  });

  app.post('/api/documents/:id/versions', async (req, reply) => {
    const { id } = req.params as { id: string };
    const { shareToken } = req.query as { shareToken?: string };
    const actor = await resolveActor(req);
    const access = await getDocumentAccess(id, actor, shareToken);

    if (!actor || !access || !hasMinRole(access.role, 'editor')) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '需要编辑权限才能保存版本快照' },
      });
    }

    const parsed = createSnapshotSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || '请输入版本备注',
        },
      });
    }

    const state =
      (await getLiveOrStoredCrdtState(id)) ??
      Buffer.from(Y.encodeStateAsUpdate(new Y.Doc()));

    const snapId = crypto.randomUUID();
    const now = new Date();
    const db = getDb();
    await db.insert(versionSnapshots).values({
      id: snapId,
      docId: id,
      label: parsed.data.label,
      isAuto: false,
      crdtState: state,
      createdBy: actor.id,
      createdByName: actor.name,
      createdAt: now,
    });

    const dto: VersionSnapshotDTO = {
      id: snapId,
      docId: id,
      label: parsed.data.label,
      isAuto: false,
      createdBy: actor.id,
      createdByName: actor.name,
      createdAt: now.toISOString(),
    };
    return reply.code(201).send({ data: dto });
  });

  app.get('/api/documents/:id/versions/:verId/preview', async (req, reply) => {
    const { id, verId } = req.params as { id: string; verId: string };
    const { shareToken } = req.query as { shareToken?: string };
    const actor = await resolveActor(req);
    const access = await getDocumentAccess(id, actor, shareToken);

    if (!access || access.role === 'none') {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '无权预览该版本' },
      });
    }

    const db = getDb();
    const snap = await db.query.versionSnapshots.findFirst({
      where: and(
        eq(versionSnapshots.id, verId),
        eq(versionSnapshots.docId, id),
      ),
    });
    if (!snap) {
      return reply.code(404).send({
        error: { code: 'NOT_FOUND', message: '版本快照不存在' },
      });
    }

    const tempDoc = new Y.Doc();
    if (snap.crdtState.length > 0) {
      Y.applyUpdate(tempDoc, new Uint8Array(snap.crdtState));
    }
    const { nodes, edges } = readDiagramFromYDoc(tempDoc);
    const { svg } = serializeDiagramToSvg(nodes, edges, {
      scope: 'all',
      background: 'white',
      padding: 24,
    });

    return {
      data: {
        id: snap.id,
        label: snap.label,
        createdAt: snap.createdAt.toISOString(),
        createdByName: snap.createdByName,
        nodeCount: nodes.length,
        edgeCount: edges.length,
        previewSvg: svg,
      },
    };
  });

  app.post('/api/documents/:id/versions/:verId/restore', async (req, reply) => {
    const { id, verId } = req.params as { id: string; verId: string };
    const { shareToken } = req.query as { shareToken?: string };
    const actor = await resolveActor(req);
    const access = await getDocumentAccess(id, actor, shareToken);

    if (!actor || !access || !hasMinRole(access.role, 'editor')) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '需要编辑权限才能恢复版本' },
      });
    }

    const db = getDb();
    const snap = await db.query.versionSnapshots.findFirst({
      where: and(
        eq(versionSnapshots.id, verId),
        eq(versionSnapshots.docId, id),
      ),
    });
    if (!snap) {
      return reply.code(404).send({
        error: { code: 'NOT_FOUND', message: '版本快照不存在' },
      });
    }

    await restoreVersionToLiveRoom(
      id,
      snap.crdtState,
      actor,
      localeFromRequest(req),
    );
    return { data: { ok: true } };
  });
}
