import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import {
  createCommentMessageSchema,
  createCommentThreadSchema,
  hasMinRole,
  updateCommentMessageSchema,
  updateThreadStatusSchema,
  type CommentMessageDTO,
  type CommentThreadDTO,
} from '@looma/shared';
import { resolveActor } from '../auth/index.js';
import { broadcastRoomEvent } from '../collab/hocuspocus.js';
import { getDb } from '../db/index.js';
import {
  commentMessages,
  commentThreads,
  type CommentMessageRow,
  type CommentThreadRow,
} from '../db/schema.js';
import { getDocumentAccess } from '../services/permissions.js';

function toMessageDTO(row: CommentMessageRow): CommentMessageDTO {
  return {
    id: row.id,
    threadId: row.threadId,
    authorId: row.authorId,
    authorName: row.authorName,
    authorColor: row.authorColor,
    content: row.content,
    mentions: Array.isArray(row.mentions) ? row.mentions : [],
    editedAt: row.editedAt ? row.editedAt.toISOString() : null,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function toThreadDTO(
  row: CommentThreadRow,
  messages: CommentMessageDTO[],
): CommentThreadDTO {
  return {
    id: row.id,
    docId: row.docId,
    seqNo: row.seqNo,
    anchorType: row.anchorType as 'node' | 'canvas',
    targetNodeId: row.targetNodeId ?? null,
    anchorX: row.anchorX,
    anchorY: row.anchorY,
    status: row.status as 'open' | 'resolved',
    resolvedBy: row.resolvedBy ?? null,
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    messages,
  };
}

export async function registerCommentRoutes(app: FastifyInstance): Promise<void> {
  // List comments for a document
  app.get('/api/documents/:id/comments', async (req, reply) => {
    const { id } = req.params as { id: string };
    const { shareToken, status, mine } = req.query as {
      shareToken?: string;
      status?: string;
      mine?: string;
    };
    const actor = await resolveActor(req);
    const access = await getDocumentAccess(id, actor, shareToken);

    if (!access || access.role === 'none') {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '无权查看评论' },
      });
    }

    const db = getDb();
    const conditions = [eq(commentThreads.docId, id)];
    if (status === 'open' || status === 'resolved') {
      conditions.push(eq(commentThreads.status, status));
    }

    const threadRows = await db
      .select()
      .from(commentThreads)
      .where(and(...conditions))
      .orderBy(desc(commentThreads.updatedAt));

    if (threadRows.length === 0) {
      return { data: [] as CommentThreadDTO[] };
    }

    const threadIds = threadRows.map((t) => t.id);
    const msgRows = await db
      .select()
      .from(commentMessages)
      .where(
        and(
          inArray(commentMessages.threadId, threadIds),
          isNull(commentMessages.deletedAt),
        ),
      )
      .orderBy(asc(commentMessages.createdAt));

    const msgMap = new Map<string, CommentMessageDTO[]>();
    for (const m of msgRows) {
      const list = msgMap.get(m.threadId) ?? [];
      list.push(toMessageDTO(m));
      msgMap.set(m.threadId, list);
    }

    let result = threadRows.map((t) => toThreadDTO(t, msgMap.get(t.id) ?? []));

    if (mine === 'true' && actor) {
      result = result.filter((t) =>
        t.messages.some(
          (m) => m.authorId === actor.id || m.mentions.includes(actor.id),
        ),
      );
    }

    return { data: result };
  });

  // Create new comment thread (node-anchored or canvas-anchored)
  app.post('/api/documents/:id/comments', async (req, reply) => {
    const { id } = req.params as { id: string };
    const { shareToken } = req.query as { shareToken?: string };
    const actor = await resolveActor(req);
    const access = await getDocumentAccess(id, actor, shareToken);

    if (!access) {
      return reply.code(404).send({
        error: { code: 'NOT_FOUND', message: '流程图不存在' },
      });
    }
    if (!actor) {
      return reply.code(401).send({
        error: { code: 'IDENTITY_REQUIRED', message: '请先登录或填写访客昵称后再评论' },
      });
    }
    if (!hasMinRole(access.role, 'commenter')) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '当前仅查看权限，无法添加评论' },
      });
    }

    const parsed = createCommentThreadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || '评论内容无效',
        },
      });
    }

    const db = getDb();
    const threadId = crypto.randomUUID();
    const messageId = crypto.randomUUID();
    const now = new Date();

    const { threadDTO } = await db.transaction(async (tx) => {
      const maxRes = await tx
        .select({
          nextSeq: sql<number>`COALESCE(MAX(${commentThreads.seqNo}), 0) + 1`,
        })
        .from(commentThreads)
        .where(eq(commentThreads.docId, id))
        .for('update');
      const seqNo = Number(maxRes[0]?.nextSeq ?? 1);

      await tx.insert(commentThreads).values({
        id: threadId,
        docId: id,
        seqNo,
        anchorType: parsed.data.anchorType,
        targetNodeId:
          parsed.data.anchorType === 'node'
            ? (parsed.data.targetNodeId ?? null)
            : null,
        anchorX: parsed.data.anchorX,
        anchorY: parsed.data.anchorY,
        status: 'open',
        createdAt: now,
        updatedAt: now,
      });

      await tx.insert(commentMessages).values({
        id: messageId,
        threadId,
        authorId: actor.id,
        authorName: actor.name,
        authorColor: actor.color,
        content: parsed.data.content,
        mentions: parsed.data.mentions,
        createdAt: now,
      });

      const msgDTO: CommentMessageDTO = {
        id: messageId,
        threadId,
        authorId: actor.id,
        authorName: actor.name,
        authorColor: actor.color,
        content: parsed.data.content,
        mentions: parsed.data.mentions,
        editedAt: null,
        deletedAt: null,
        createdAt: now.toISOString(),
      };

      const thread: CommentThreadDTO = {
        id: threadId,
        docId: id,
        seqNo,
        anchorType: parsed.data.anchorType,
        targetNodeId:
          parsed.data.anchorType === 'node'
            ? (parsed.data.targetNodeId ?? null)
            : null,
        anchorX: parsed.data.anchorX,
        anchorY: parsed.data.anchorY,
        status: 'open',
        resolvedBy: null,
        resolvedAt: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        messages: [msgDTO],
      };
      return { threadDTO: thread };
    });

    broadcastRoomEvent(id, {
      type: 'comment.thread_created',
      thread: threadDTO,
    });

    return reply.code(201).send({ data: threadDTO });
  });

  // Reply to a comment thread
  app.post('/api/comments/:threadId/messages', async (req, reply) => {
    const { threadId } = req.params as { threadId: string };
    const { shareToken } = req.query as { shareToken?: string };
    const actor = await resolveActor(req);

    const db = getDb();
    const thread = await db.query.commentThreads.findFirst({
      where: eq(commentThreads.id, threadId),
    });
    if (!thread) {
      return reply.code(404).send({
        error: { code: 'NOT_FOUND', message: '评论串不存在' },
      });
    }

    const access = await getDocumentAccess(thread.docId, actor, shareToken);
    if (!actor) {
      return reply.code(401).send({
        error: { code: 'IDENTITY_REQUIRED', message: '请先登录或填写访客昵称后再回复' },
      });
    }
    if (!access || !hasMinRole(access.role, 'commenter')) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '无权回复该评论' },
      });
    }

    const parsed = createCommentMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || '回复内容无效',
        },
      });
    }

    const messageId = crypto.randomUUID();
    const now = new Date();
    await db.insert(commentMessages).values({
      id: messageId,
      threadId,
      authorId: actor.id,
      authorName: actor.name,
      authorColor: actor.color,
      content: parsed.data.content,
      mentions: parsed.data.mentions,
      createdAt: now,
    });
    await db
      .update(commentThreads)
      .set({ updatedAt: now })
      .where(eq(commentThreads.id, threadId));

    const messageDTO: CommentMessageDTO = {
      id: messageId,
      threadId,
      authorId: actor.id,
      authorName: actor.name,
      authorColor: actor.color,
      content: parsed.data.content,
      mentions: parsed.data.mentions,
      editedAt: null,
      deletedAt: null,
      createdAt: now.toISOString(),
    };

    broadcastRoomEvent(thread.docId, {
      type: 'comment.message_created',
      threadId,
      message: messageDTO,
    });

    return reply.code(201).send({ data: messageDTO });
  });

  // Edit own comment message
  app.patch('/api/comments/messages/:msgId', async (req, reply) => {
    const { msgId } = req.params as { msgId: string };
    const actor = await resolveActor(req);
    if (!actor) {
      return reply.code(401).send({
        error: { code: 'AUTH_REQUIRED', message: '未识别身份' },
      });
    }

    const db = getDb();
    const msg = await db.query.commentMessages.findFirst({
      where: eq(commentMessages.id, msgId),
    });
    if (!msg || msg.deletedAt) {
      return reply.code(404).send({
        error: { code: 'NOT_FOUND', message: '评论消息不存在' },
      });
    }
    if (msg.authorId !== actor.id) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '仅可编辑本人发出的评论' },
      });
    }

    const parsed = updateCommentMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: '评论内容不能为空' },
      });
    }

    const now = new Date();
    const nextMentions = parsed.data.mentions ?? msg.mentions;
    await db
      .update(commentMessages)
      .set({
        content: parsed.data.content,
        mentions: nextMentions,
        editedAt: now,
      })
      .where(eq(commentMessages.id, msgId));

    const thread = await db.query.commentThreads.findFirst({
      where: eq(commentThreads.id, msg.threadId),
    });

    const updatedDTO = toMessageDTO({
      ...msg,
      content: parsed.data.content,
      mentions: nextMentions,
      editedAt: now,
    });

    if (thread) {
      broadcastRoomEvent(thread.docId, {
        type: 'comment.message_updated',
        threadId: thread.id,
        message: updatedDTO,
      });
    }

    return { data: updatedDTO };
  });

  // Delete comment message
  app.delete('/api/comments/messages/:msgId', async (req, reply) => {
    const { msgId } = req.params as { msgId: string };
    const { shareToken } = req.query as { shareToken?: string };
    const actor = await resolveActor(req);
    if (!actor) {
      return reply.code(401).send({
        error: { code: 'AUTH_REQUIRED', message: '未识别身份' },
      });
    }

    const db = getDb();
    const msg = await db.query.commentMessages.findFirst({
      where: eq(commentMessages.id, msgId),
    });
    if (!msg || msg.deletedAt) {
      return reply.code(404).send({
        error: { code: 'NOT_FOUND', message: '评论消息不存在' },
      });
    }
    const thread = await db.query.commentThreads.findFirst({
      where: eq(commentThreads.id, msg.threadId),
    });
    if (!thread) {
      return reply.code(404).send({
        error: { code: 'NOT_FOUND', message: '评论串不存在' },
      });
    }

    const access = await getDocumentAccess(thread.docId, actor, shareToken);
    const isAuthor = msg.authorId === actor.id;
    const isOwner = access?.role === 'owner';
    if (!isAuthor && !isOwner) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '仅作者或文档所有者可删除评论' },
      });
    }

    await db
      .update(commentMessages)
      .set({ deletedAt: new Date() })
      .where(eq(commentMessages.id, msgId));

    const remaining = await db
      .select({ id: commentMessages.id })
      .from(commentMessages)
      .where(
        and(
          eq(commentMessages.threadId, thread.id),
          isNull(commentMessages.deletedAt),
        ),
      );

    let threadRemoved = false;
    if (remaining.length === 0) {
      await db.delete(commentThreads).where(eq(commentThreads.id, thread.id));
      threadRemoved = true;
    }

    broadcastRoomEvent(thread.docId, {
      type: 'comment.message_deleted',
      threadId: thread.id,
      messageId: msgId,
      threadRemoved,
    });

    return { data: { ok: true, threadRemoved } };
  });

  // Resolve or reopen comment thread
  app.patch('/api/comments/:threadId/status', async (req, reply) => {
    const { threadId } = req.params as { threadId: string };
    const { shareToken } = req.query as { shareToken?: string };
    const actor = await resolveActor(req);

    const db = getDb();
    const thread = await db.query.commentThreads.findFirst({
      where: eq(commentThreads.id, threadId),
    });
    if (!thread) {
      return reply.code(404).send({
        error: { code: 'NOT_FOUND', message: '评论串不存在' },
      });
    }

    const access = await getDocumentAccess(thread.docId, actor, shareToken);
    if (!actor || !access || !hasMinRole(access.role, 'commenter')) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: '无权修改评论状态' },
      });
    }

    const parsed = updateThreadStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: '状态值无效' },
      });
    }

    const now = new Date();
    const resolvedBy = parsed.data.status === 'resolved' ? actor.name : null;
    const resolvedAt = parsed.data.status === 'resolved' ? now : null;

    await db
      .update(commentThreads)
      .set({
        status: parsed.data.status,
        resolvedBy,
        resolvedAt,
        updatedAt: now,
      })
      .where(eq(commentThreads.id, threadId));

    broadcastRoomEvent(thread.docId, {
      type: 'comment.thread_status_changed',
      threadId,
      status: parsed.data.status,
      resolvedBy,
      resolvedAt: resolvedAt ? resolvedAt.toISOString() : null,
    });

    return {
      data: {
        id: threadId,
        status: parsed.data.status,
        resolvedBy,
        resolvedAt: resolvedAt ? resolvedAt.toISOString() : null,
      },
    };
  });
}
