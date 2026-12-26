import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  aiModelPatchSchema,
  aiModelWriteSchema,
} from '@looma/shared';
import { resolveActor } from '../auth/index.js';
import {
  AiModelError,
  createAiModel,
  deleteAiModel,
  disableAiModel,
  enableAiModel,
  listAiModels,
  setPrimaryAiModel,
  updateAiModel,
} from '../services/ai-models.js';

async function requireRegisteredUser(
  req: FastifyRequest,
  reply: FastifyReply,
) {
  const actor = await resolveActor(req);
  if (!actor || actor.type !== 'user') {
    reply.code(401).send({
      error: { code: 'AUTH_REQUIRED', message: '请先登录后再管理设置' },
    });
    return null;
  }
  return actor;
}

function sendModelError(reply: FastifyReply, err: unknown) {
  if (err instanceof AiModelError) {
    return reply.code(err.status).send({
      error: { code: err.code, message: err.message },
    });
  }
  throw err;
}

export async function registerSettingsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/settings/ai-models', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    return { data: await listAiModels() };
  });

  app.post('/api/settings/ai-models', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    const parsed = aiModelWriteSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || '模型参数格式错误',
        },
      });
    }
    try {
      const created = await createAiModel(parsed.data);
      return reply.code(201).send({ data: created });
    } catch (err) {
      return sendModelError(reply, err);
    }
  });

  app.patch('/api/settings/ai-models/:id', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    const parsed = aiModelPatchSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || '模型参数格式错误',
        },
      });
    }
    try {
      const { id } = req.params as { id: string };
      return { data: await updateAiModel(id, parsed.data) };
    } catch (err) {
      return sendModelError(reply, err);
    }
  });

  app.delete('/api/settings/ai-models/:id', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    try {
      const { id } = req.params as { id: string };
      await deleteAiModel(id);
      return { data: { ok: true } };
    } catch (err) {
      return sendModelError(reply, err);
    }
  });

  app.post('/api/settings/ai-models/:id/enable', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    try {
      const { id } = req.params as { id: string };
      return { data: await enableAiModel(id) };
    } catch (err) {
      return sendModelError(reply, err);
    }
  });

  app.post('/api/settings/ai-models/:id/disable', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    try {
      const { id } = req.params as { id: string };
      return { data: await disableAiModel(id) };
    } catch (err) {
      return sendModelError(reply, err);
    }
  });

  app.post('/api/settings/ai-models/:id/primary', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    try {
      const { id } = req.params as { id: string };
      return { data: await setPrimaryAiModel(id) };
    } catch (err) {
      return sendModelError(reply, err);
    }
  });
}
