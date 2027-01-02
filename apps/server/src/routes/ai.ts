import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  diagramTypeOrDefault,
  generateFlowchartRequestSchema,
  getDiagramTypeSpec,
  hasMinRole,
  sketchToFlowchartRequestSchema,
  type Actor,
  type DiagramType,
} from '@looma/shared';
import { resolveActor } from '../auth/index.js';
import { localeFromRequest } from '../i18n/locale.js';
import {
  enqueueSketchJob,
  getSketchJobStatus,
} from '../queue/index.js';
import { isQueueEnabled } from '../redis/client.js';
import { getDocumentAccess } from '../services/permissions.js';
import { isAiConfigured } from '../services/ai-models.js';
import {
  BillingError,
  recordAiGenerationUsage,
} from '../services/billing.js';
import { resolveWorkspaceForActor } from '../services/organizations.js';
import { documents } from '../db/schema.js';
import { getDb } from '../db/index.js';
import { eq } from 'drizzle-orm';
import type { WorkspaceRef } from '@looma/shared';
import {
  canGenerateTextWithoutModel,
  generateFlowchartFromText,
  recognizeSketchToFlowchart,
  SketchVisionError,
  type SketchRecognitionOutput,
} from '../services/sketch-vision.js';

export interface AiRouteOptions {
  recognizeSketch?: typeof recognizeSketchToFlowchart;
  generateFromText?: typeof generateFlowchartFromText;
}

async function assertDocEditor(
  docId: string | undefined,
  actor: Actor,
  shareToken: string | null | undefined,
  reply: FastifyReply,
): Promise<boolean> {
  if (!docId) return true;
  const access = await getDocumentAccess(docId, actor, shareToken ?? undefined);
  if (!access) {
    reply.code(404).send({
      error: { code: 'NOT_FOUND', message: '目标流程图不存在' },
    });
    return false;
  }
  if (!hasMinRole(access.role, 'editor')) {
    reply.code(403).send({
      error: {
        code: 'FORBIDDEN',
        message: '只有拥有编辑权限的协作者才能将生成结果写入当前画布',
      },
    });
    return false;
  }
  return true;
}

async function resolveDiagramType(
  docId: string | undefined,
  requested: DiagramType | undefined,
  reply: FastifyReply,
): Promise<DiagramType | null> {
  const requestedType = diagramTypeOrDefault(requested);
  if (!docId) {
    if (requested && !getDiagramTypeSpec(requestedType).features.aiDiagram) {
      reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: '当前图类型不支持 AI 建图' },
      });
      return null;
    }
    return requestedType;
  }
  const db = getDb();
  const doc = await db.query.documents.findFirst({
    where: eq(documents.id, docId),
  });
  const current = diagramTypeOrDefault(doc?.diagramType);
  if (requested && requested !== current) {
    reply.code(400).send({
      error: { code: 'DIAGRAM_TYPE_MISMATCH', message: '生成类型与当前文档不一致' },
    });
    return null;
  }
  return current;
}

async function resolveAiWorkspace(
  actor: Actor,
  input: {
    docId?: string;
    workspaceType?: string;
    workspaceId?: string;
  },
): Promise<WorkspaceRef> {
  if (input.docId) {
    const db = getDb();
    const doc = await db.query.documents.findFirst({
      where: eq(documents.id, input.docId),
    });
    if (doc) {
      return {
        type: doc.workspaceType === 'organization' ? 'organization' : 'personal',
        id: doc.workspaceId || doc.ownerId,
      };
    }
  }
  if (actor.type !== 'user') {
    return { type: 'personal', id: actor.id };
  }
  return resolveWorkspaceForActor(
    actor.id,
    input.workspaceType,
    input.workspaceId,
  );
}

async function sendVisionError(
  req: FastifyRequest,
  reply: FastifyReply,
  err: unknown,
  fallbackMessage: string,
) {
  if (err instanceof SketchVisionError) {
    return reply.code(err.status).send({
      error: {
        code: err.code,
        message: err.message,
      },
    });
  }
  req.log.error(err, fallbackMessage);
  return reply.code(500).send({
    error: {
      code: 'INTERNAL_ERROR',
      message: fallbackMessage,
    },
  });
}

export async function registerAiRoutes(
  app: FastifyInstance,
  options: AiRouteOptions = {},
): Promise<void> {
  const recognizeFn = options.recognizeSketch ?? recognizeSketchToFlowchart;
  const generateTextFn = options.generateFromText ?? generateFlowchartFromText;

  app.get('/api/ai/status', async (req, reply) => {
    const actor = await resolveActor(req);
    if (!actor) {
      return reply.code(401).send({
        error: {
          code: 'AUTH_REQUIRED',
          message: '请先登录或设置访客昵称后再查看 AI 状态',
        },
      });
    }
    return { data: { configured: await isAiConfigured() } };
  });

  app.post('/api/ai/generate-flowchart', async (req, reply) => {
    const actor = await resolveActor(req);
    if (!actor) {
      return reply.code(401).send({
        error: {
          code: 'AUTH_REQUIRED',
          message: '请先登录或设置访客昵称后再使用 AI 建图',
        },
      });
    }

    const parsed = generateFlowchartRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || '生成参数格式错误';
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: firstIssue,
        },
      });
    }

    const allowed = await assertDocEditor(
      parsed.data.docId,
      actor,
      parsed.data.shareToken,
      reply,
    );
    if (!allowed) return;

    let workspace: WorkspaceRef;
    try {
      workspace = await resolveAiWorkspace(actor, parsed.data);
    } catch (err) {
      if (err instanceof BillingError) {
        return reply.code(err.status).send({
          error: { code: err.code, message: err.message },
        });
      }
      throw err;
    }

    const locale = localeFromRequest(req);
    const diagramType = await resolveDiagramType(
      parsed.data.docId,
      parsed.data.diagramType,
      reply,
    );
    if (!diagramType) return;
    const skipQueue =
      parsed.data.source === 'text' &&
      canGenerateTextWithoutModel(parsed.data.content, diagramType);

    if (isQueueEnabled() && !options.recognizeSketch && !options.generateFromText && !skipQueue) {
      try {
        const jobId = await enqueueSketchJob({
          actorId: actor.id,
          source: parsed.data.source,
          imageDataUrl:
            parsed.data.source === 'image' ? parsed.data.imageDataUrl : undefined,
          content: parsed.data.source === 'text' ? parsed.data.content : undefined,
          hint: parsed.data.hint,
          detailLevel:
            parsed.data.source === 'image' ? parsed.data.detailLevel : undefined,
          locale,
          diagramType,
          workspaceType: workspace.type,
          workspaceId: workspace.id,
        });
        return reply.code(202).send({
          data: { jobId, status: 'queued' },
        });
      } catch (err) {
        req.log.error(err, 'Failed to enqueue generate job');
        return reply.code(503).send({
          error: {
            code: 'AI_QUEUE_UNAVAILABLE',
            message: '生成任务队列暂时不可用，请稍后重试',
          },
        });
      }
    }

    try {
      const result: SketchRecognitionOutput =
        parsed.data.source === 'image'
          ? await recognizeFn({
              imageDataUrl: parsed.data.imageDataUrl,
              hint: parsed.data.hint,
              detailLevel: parsed.data.detailLevel,
              locale,
              diagramType,
            })
          : await generateTextFn({
              content: parsed.data.content,
              hint: parsed.data.hint,
              locale,
              diagramType,
            });
      await recordAiGenerationUsage({
        actorUserId: actor.id,
        actorType: actor.type,
        workspace,
      }).catch(() => {});
      return reply.code(200).send({ data: result });
    } catch (err) {
      return sendVisionError(req, reply, err, 'AI 建图服务出现异常，请稍后重试');
    }
  });

  app.post('/api/ai/sketch-to-flowchart', async (req, reply) => {
    const actor = await resolveActor(req);
    if (!actor) {
      return reply.code(401).send({
        error: {
          code: 'AUTH_REQUIRED',
          message: '请先登录或设置访客昵称后再使用 AI 识图还原',
        },
      });
    }

    const parsed = sketchToFlowchartRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || '图片参数格式错误';
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: firstIssue,
        },
      });
    }

    const { imageDataUrl, docId, shareToken, hint, detailLevel } = parsed.data;
    const allowed = await assertDocEditor(docId, actor, shareToken, reply);
    if (!allowed) return;
    const diagramType = await resolveDiagramType(docId, parsed.data.diagramType, reply);
    if (!diagramType) return;

    let workspace: WorkspaceRef;
    try {
      workspace = await resolveAiWorkspace(actor, parsed.data);
    } catch (err) {
      if (err instanceof BillingError) {
        return reply.code(err.status).send({
          error: { code: err.code, message: err.message },
        });
      }
      throw err;
    }

    if (isQueueEnabled() && !options.recognizeSketch) {
      try {
        const jobId = await enqueueSketchJob({
          actorId: actor.id,
          source: 'image',
          imageDataUrl,
          hint,
          detailLevel,
          locale: localeFromRequest(req),
          diagramType,
          workspaceType: workspace.type,
          workspaceId: workspace.id,
        });
        return reply.code(202).send({
          data: { jobId, status: 'queued' },
        });
      } catch (err) {
        req.log.error(err, 'Failed to enqueue sketch job');
        return reply.code(503).send({
          error: {
            code: 'AI_QUEUE_UNAVAILABLE',
            message: '识图任务队列暂时不可用，请稍后重试',
          },
        });
      }
    }

    try {
      const result: SketchRecognitionOutput = await recognizeFn({
        imageDataUrl,
        hint,
        detailLevel,
        locale: localeFromRequest(req),
        diagramType,
      });
      await recordAiGenerationUsage({
        actorUserId: actor.id,
        actorType: actor.type,
        workspace,
      }).catch(() => {});
      return reply.code(200).send({ data: result });
    } catch (err) {
      return sendVisionError(req, reply, err, 'AI 识图服务出现异常，请稍后重试');
    }
  });

  app.get('/api/ai/jobs/:jobId', async (req, reply) => {
    const actor = await resolveActor(req);
    if (!actor) {
      return reply.code(401).send({
        error: {
          code: 'AUTH_REQUIRED',
          message: '请先登录后再查询生成任务',
        },
      });
    }

    if (!isQueueEnabled()) {
      return reply.code(404).send({
        error: { code: 'NOT_FOUND', message: '当前环境未启用生成任务队列' },
      });
    }

    const { jobId } = req.params as { jobId: string };
    const status = await getSketchJobStatus(jobId, actor.id);
    if (status.status === 'missing') {
      return reply.code(404).send({
        error: { code: 'NOT_FOUND', message: '生成任务不存在或已过期' },
      });
    }
    return { data: status };
  });
}
