import { z } from 'zod';

export const guestSessionSchema = z.object({
  nickname: z.string().trim().min(1, '请输入昵称').max(32, '昵称最多 32 个字符'),
});

export const createDocumentSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  template: z.enum(['blank', 'registration-demo']).optional(),
  initialDiagram: z
    .object({
      nodes: z.array(z.lazy(() => flowNodeSchema)).max(500),
      edges: z.array(z.lazy(() => flowEdgeSchema)).max(1000),
    })
    .optional(),
});

export const updateDocumentSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  thumbnailSvg: z.string().max(60000).nullable().optional(),
});

export const updateShareSchema = z.object({
  linkPermission: z.enum(['none', 'viewer', 'commenter', 'editor']).optional(),
  allowGuest: z.boolean().optional(),
  regenerateToken: z.boolean().optional(),
});

export const upsertMemberSchema = z.object({
  email: z.string().trim().email('请输入有效邮箱'),
  role: z.enum(['viewer', 'commenter', 'editor']),
});

export const createCommentThreadSchema = z.object({
  anchorType: z.enum(['node', 'canvas']),
  targetNodeId: z.string().max(64).nullable().optional(),
  anchorX: z.number().finite(),
  anchorY: z.number().finite(),
  content: z.string().trim().min(1, '评论内容不能为空').max(2000),
  mentions: z.array(z.string().max(64)).max(20).optional().default([]),
});

export const createCommentMessageSchema = z.object({
  content: z.string().trim().min(1, '回复内容不能为空').max(2000),
  mentions: z.array(z.string().max(64)).max(20).optional().default([]),
});

export const updateCommentMessageSchema = z.object({
  content: z.string().trim().min(1, '评论内容不能为空').max(2000),
  mentions: z.array(z.string().max(64)).max(20).optional(),
});

export const updateThreadStatusSchema = z.object({
  status: z.enum(['open', 'resolved']),
});

export const createSnapshotSchema = z.object({
  label: z.string().trim().min(1, '请输入版本备注').max(120),
});

const flowNodeStyleSchema = z.object({
  fill: z.string().max(64),
  stroke: z.string().max(64),
  textColor: z.string().max(64),
  strokeWidth: z.union([z.literal(1), z.literal(1.5), z.literal(2)]),
  lineStyle: z.enum(['solid', 'dashed']),
  textAlign: z.enum(['left', 'center', 'right']),
});

export const flowNodeSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(['startEnd', 'process', 'decision', 'io', 'subprocess', 'text', 'frame']),
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().positive().max(5000),
  height: z.number().positive().max(5000),
  text: z.string().max(2000),
  style: flowNodeStyleSchema,
  parentId: z.string().max(64).nullable(),
  groupId: z.string().max(64).nullable(),
  zIndex: z.number().finite(),
});

export const flowEdgeSchema = z.object({
  id: z.string().min(1).max(64),
  source: z.string().min(1).max(64),
  sourceHandle: z.enum(['top', 'right', 'bottom', 'left']),
  target: z.string().min(1).max(64),
  targetHandle: z.enum(['top', 'right', 'bottom', 'left']),
  routeType: z.enum(['smoothstep', 'straight', 'bezier']),
  lineStyle: z.enum(['solid', 'dashed']),
  stroke: z.string().max(64),
  strokeWidth: z.union([z.literal(1), z.literal(1.5), z.literal(2)]),
  startArrow: z.enum(['none', 'arrowClosed', 'arrowOpen']),
  endArrow: z.enum(['none', 'arrowClosed', 'arrowOpen']),
  label: z.string().max(200),
});

export const diagramJsonSchema = z.object({
  schemaVersion: z.literal(1),
  title: z.string().min(1).max(120),
  nodes: z.array(flowNodeSchema).max(2000),
  edges: z.array(flowEdgeSchema).max(4000),
});

export const sketchToFlowchartRequestSchema = z.object({
  imageDataUrl: z
    .string()
    .min(32, '请先上传有效的图片')
    .max(6_000_000, '图片体积过大，请压缩后再试')
    .refine(
      (v) => /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(v),
      '仅支持 PNG、JPEG 或 WebP 格式的图片',
    ),
  docId: z.string().uuid().optional(),
  shareToken: z.string().max(64).nullable().optional(),
  hint: z.string().trim().max(240).optional(),
  detailLevel: z.enum(['auto', 'high']).optional().default('high'),
});
