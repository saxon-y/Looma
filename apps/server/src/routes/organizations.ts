import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  createOrganizationInviteSchema,
  createOrganizationSchema,
  updateOrganizationMemberSchema,
  updateOrganizationSchema,
} from '@looma/shared';
import { resolveActor } from '../auth/index.js';
import { BillingError, getBillingContext, loadUserRow } from '../services/billing.js';
import {
  acceptOrganizationInvite,
  createOrganization,
  getInvitePreview,
  getOrganizationDetail,
  inviteOrganizationMember,
  listUserWorkspaces,
  removeOrganizationMember,
  renameOrganization,
  revokeOrganizationInvite,
  updateOrganizationMemberRole,
} from '../services/organizations.js';

async function requireRegisteredUser(req: FastifyRequest, reply: FastifyReply) {
  const actor = await resolveActor(req);
  if (!actor || actor.type !== 'user') {
    reply.code(401).send({
      error: { code: 'AUTH_REQUIRED', message: '请先登录' },
    });
    return null;
  }
  return actor;
}

function sendBillingError(reply: FastifyReply, err: unknown) {
  if (err instanceof BillingError) {
    return reply.code(err.status).send({
      error: { code: err.code, message: err.message },
    });
  }
  throw err;
}

export async function registerOrganizationRoutes(
  app: FastifyInstance,
): Promise<void> {
  app.get('/api/workspaces', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    const user = await loadUserRow(actor.id);
    if (!user) {
      return reply.code(401).send({
        error: { code: 'AUTH_REQUIRED', message: '请先登录' },
      });
    }
    return {
      data: {
        billing: await getBillingContext(user),
        workspaces: await listUserWorkspaces(actor.id, actor.name),
      },
    };
  });

  app.post('/api/organizations', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    const parsed = createOrganizationSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: parsed.error.issues[0]?.message || 'VALIDATION_ERROR',
          message: '企业名称无效',
        },
      });
    }
    try {
      const created = await createOrganization(actor.id, parsed.data.name);
      return reply.code(201).send({ data: created });
    } catch (err) {
      return sendBillingError(reply, err);
    }
  });

  app.get('/api/organizations/:id', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    try {
      const { id } = req.params as { id: string };
      return { data: await getOrganizationDetail(id, actor.id) };
    } catch (err) {
      return sendBillingError(reply, err);
    }
  });

  app.patch('/api/organizations/:id', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    const parsed = updateOrganizationSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: parsed.error.issues[0]?.message || 'VALIDATION_ERROR',
          message: '企业名称无效',
        },
      });
    }
    try {
      const { id } = req.params as { id: string };
      return { data: await renameOrganization(id, actor.id, parsed.data.name) };
    } catch (err) {
      return sendBillingError(reply, err);
    }
  });

  app.post('/api/organizations/:id/invites', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    const parsed = createOrganizationInviteSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || '邀请参数无效',
        },
      });
    }
    try {
      const { id } = req.params as { id: string };
      const invite = await inviteOrganizationMember(
        id,
        actor.id,
        parsed.data.email,
        parsed.data.role,
      );
      return reply.code(201).send({ data: invite });
    } catch (err) {
      return sendBillingError(reply, err);
    }
  });

  app.delete('/api/organizations/:id/invites/:inviteId', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    try {
      const { id, inviteId } = req.params as { id: string; inviteId: string };
      await revokeOrganizationInvite(id, actor.id, inviteId);
      return { data: { ok: true } };
    } catch (err) {
      return sendBillingError(reply, err);
    }
  });

  app.patch('/api/organizations/:id/members/:userId', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    const parsed = updateOrganizationMemberSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: '角色参数无效' },
      });
    }
    try {
      const { id, userId } = req.params as { id: string; userId: string };
      await updateOrganizationMemberRole(id, actor.id, userId, parsed.data.role);
      return { data: { ok: true } };
    } catch (err) {
      return sendBillingError(reply, err);
    }
  });

  app.delete('/api/organizations/:id/members/:userId', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    try {
      const { id, userId } = req.params as { id: string; userId: string };
      await removeOrganizationMember(id, actor.id, userId);
      return { data: { ok: true } };
    } catch (err) {
      return sendBillingError(reply, err);
    }
  });

  app.get('/api/invites/:token', async (req, reply) => {
    try {
      const { token } = req.params as { token: string };
      return { data: await getInvitePreview(token) };
    } catch (err) {
      return sendBillingError(reply, err);
    }
  });

  app.post('/api/invites/:token/accept', async (req, reply) => {
    const actor = await requireRegisteredUser(req, reply);
    if (!actor) return;
    try {
      const { token } = req.params as { token: string };
      const user = await loadUserRow(actor.id);
      const org = await acceptOrganizationInvite(
        token,
        actor.id,
        user?.email ?? actor.email,
      );
      return { data: org };
    } catch (err) {
      return sendBillingError(reply, err);
    }
  });
}
