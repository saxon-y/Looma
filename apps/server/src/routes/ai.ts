import type { FastifyInstance } from 'fastify';
import {
  hasMinRole,
  sketchToFlowchartRequestSchema,
} from '@looma/shared';
import { resolveActor } from '../auth/index.js';
import { getDocumentAccess } from '../services/permissions.js';
import {
  recognizeSketchToFlowchart,
  SketchVisionError,
  type SketchRecognitionOutput,
} from '../services/sketch-vision.js';

export interface AiRouteOptions {
  recognizeSketch?: typeof recognizeSketchToFlowchart;
}

export async function registerAiRoutes(
  app: FastifyInstance,
  options: AiRouteOptions = {},
): Promise<void> {
  const recognizeFn = options.recognizeSketch ?? recognizeSketchToFlowchart;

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

    // When importing into an existing document, verify caller actually has editor permission
    if (docId) {
      const access = await getDocumentAccess(docId, actor, shareToken ?? undefined);
      if (!access) {
        return reply.code(404).send({
          error: { code: 'NOT_FOUND', message: '目标流程图不存在' },
        });
      }
      if (!hasMinRole(access.role, 'editor')) {
        return reply.code(403).send({
          error: {
            code: 'FORBIDDEN',
            message: '只有拥有编辑权限的协作者才能将识图结果写入当前画布',
          },
        });
      }
    }

    try {
      const result: SketchRecognitionOutput = await recognizeFn({
        imageDataUrl,
        hint,
        detailLevel,
      });
      return reply.code(200).send({ data: result });
    } catch (err) {
      if (err instanceof SketchVisionError) {
        return reply.code(err.status).send({
          error: {
            code: err.code,
            message: err.message,
          },
        });
      }
      req.log.error(err, 'Unexpected error in sketch-to-flowchart');
      return reply.code(500).send({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'AI 识图服务出现异常，请稍后重试',
        },
      });
    }
  });
}
