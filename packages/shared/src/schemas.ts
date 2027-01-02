import { z } from 'zod';
import { AI_MODEL_PROVIDERS } from './ai-models.js';
import { DIAGRAM_TYPES } from './diagram-types.js';
import { NODE_KINDS } from './node-kinds.js';

export const guestSessionSchema = z.object({
  nickname: z.string().trim().min(1, 'NICKNAME_REQUIRED').max(32, 'NICKNAME_TOO_LONG'),
});

export const diagramTypeSchema = z.enum(DIAGRAM_TYPES);

export const createDocumentSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  template: z.enum(['blank', 'registration-demo']).optional(),
  diagramType: diagramTypeSchema.optional(),
  workspaceType: z.enum(['personal', 'organization']).optional(),
  workspaceId: z.string().trim().min(1).max(36).optional(),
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
  email: z.string().trim().email('EMAIL_INVALID'),
  role: z.enum(['viewer', 'commenter', 'editor']),
});

export const createCommentThreadSchema = z.object({
  anchorType: z.enum(['node', 'canvas']),
  targetNodeId: z.string().max(64).nullable().optional(),
  anchorX: z.number().finite(),
  anchorY: z.number().finite(),
  content: z.string().trim().min(1, 'COMMENT_REQUIRED').max(2000),
  mentions: z.array(z.string().max(64)).max(20).optional().default([]),
});

export const createCommentMessageSchema = z.object({
  content: z.string().trim().min(1, 'REPLY_REQUIRED').max(2000),
  mentions: z.array(z.string().max(64)).max(20).optional().default([]),
});

export const updateCommentMessageSchema = z.object({
  content: z.string().trim().min(1, 'COMMENT_REQUIRED').max(2000),
  mentions: z.array(z.string().max(64)).max(20).optional(),
});

export const updateThreadStatusSchema = z.object({
  status: z.enum(['open', 'resolved']),
});

export const createSnapshotSchema = z.object({
  label: z.string().trim().min(1, 'VERSION_LABEL_REQUIRED').max(120),
});

const flowNodeStyleSchema = z.object({
  fill: z.string().max(80),
  stroke: z.string().max(80),
  textColor: z.string().max(80),
  strokeWidth: z.union([z.literal(1), z.literal(1.5), z.literal(2)]),
  lineStyle: z.enum(['solid', 'dashed', 'dotted']),
  textAlign: z.enum(['left', 'center', 'right']),
  opacity: z.number().min(0).max(1).optional(),
  fontFamily: z.enum(['sans', 'serif', 'mono', 'hand']).optional(),
  fontSize: z.number().min(10).max(64).optional(),
  fillStyle: z.enum(['solid', 'hachure', 'crossHatch', 'none']).optional(),
  roughness: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
});

const pointSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

export const flowNodeSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(NODE_KINDS as [typeof NODE_KINDS[number], ...typeof NODE_KINDS[number][]]),
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().positive().max(5000),
  height: z.number().positive().max(5000),
  text: z.string().max(2000),
  style: flowNodeStyleSchema,
  parentId: z.string().max(64).nullable(),
  groupId: z.string().max(64).nullable(),
  zIndex: z.number().finite(),
  hyperlink: z.string().max(2000).nullable().optional(),
  points: z.array(pointSchema).max(4000).optional(),
  imageSrc: z.string().max(2_500_000).nullable().optional(),
  crop: z
    .object({
      x: z.number().min(0).max(1),
      y: z.number().min(0).max(1),
      width: z.number().min(0.05).max(1),
      height: z.number().min(0.05).max(1),
    })
    .nullable()
    .optional(),
  embedUrl: z.string().max(2000).nullable().optional(),
  arrowEnd: z.boolean().optional(),
});

export const flowEdgeSchema = z.object({
  id: z.string().min(1).max(64),
  source: z.string().min(1).max(64),
  sourceHandle: z.enum(['top', 'right', 'bottom', 'left']),
  target: z.string().min(1).max(64),
  targetHandle: z.enum(['top', 'right', 'bottom', 'left']),
  routeType: z.enum(['smoothstep', 'straight', 'bezier']),
  lineStyle: z.enum(['solid', 'dashed', 'dotted']),
  stroke: z.string().max(80),
  strokeWidth: z.union([z.literal(1), z.literal(1.5), z.literal(2)]),
  startArrow: z.enum(['none', 'arrowClosed', 'arrowOpen']),
  endArrow: z.enum(['none', 'arrowClosed', 'arrowOpen']),
  label: z.string().max(200),
  opacity: z.number().min(0).max(1).optional(),
  roughness: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
});

export const diagramJsonSchema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  title: z.string().min(1).max(120),
  diagramType: diagramTypeSchema.optional(),
  nodes: z.array(flowNodeSchema).max(2000),
  edges: z.array(flowEdgeSchema).max(4000),
});

export const aiModelWriteSchema = z.object({
  name: z.string().trim().min(1, 'AI_MODEL_NAME_REQUIRED').max(80),
  provider: z.enum(AI_MODEL_PROVIDERS),
  apiBaseUrl: z.string().trim().min(8, 'AI_MODEL_URL_REQUIRED').max(500),
  modelId: z.string().trim().min(1, 'AI_MODEL_ID_REQUIRED').max(120),
  apiKey: z.string().trim().max(512).optional(),
});

export const aiModelPatchSchema = aiModelWriteSchema.partial();

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(1, 'ORG_NAME_REQUIRED').max(80, 'ORG_NAME_TOO_LONG'),
});

export const updateOrganizationSchema = z.object({
  name: z.string().trim().min(1, 'ORG_NAME_REQUIRED').max(80, 'ORG_NAME_TOO_LONG'),
});

export const createOrganizationInviteSchema = z.object({
  email: z.string().trim().email('EMAIL_INVALID'),
  role: z.enum(['admin', 'member']).optional().default('member'),
});

export const updateOrganizationMemberSchema = z.object({
  role: z.enum(['admin', 'member']),
});

const imageDataUrlSchema = z
  .string()
  .min(32, 'IMAGE_REQUIRED')
  .max(6_000_000, 'IMAGE_TOO_LARGE')
  .refine(
    (v) => /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(v),
    'IMAGE_TYPE_INVALID',
  );

export const sketchToFlowchartRequestSchema = z.object({
  imageDataUrl: imageDataUrlSchema,
  docId: z.string().uuid().optional(),
  shareToken: z.string().max(64).nullable().optional(),
  workspaceType: z.enum(['personal', 'organization']).optional(),
  workspaceId: z.string().trim().min(1).max(36).optional(),
  hint: z.string().trim().max(240).optional(),
  detailLevel: z.enum(['auto', 'high']).optional().default('high'),
  diagramType: diagramTypeSchema.optional(),
});

export const TEXT_FLOWCHART_MIN_CHARS = 4;
export const TEXT_FLOWCHART_MAX_CHARS = 12_000;

export const generateFlowchartRequestSchema = z.discriminatedUnion('source', [
  z.object({
    source: z.literal('image'),
    imageDataUrl: imageDataUrlSchema,
    docId: z.string().uuid().optional(),
    shareToken: z.string().max(64).nullable().optional(),
    workspaceType: z.enum(['personal', 'organization']).optional(),
    workspaceId: z.string().trim().min(1).max(36).optional(),
    hint: z.string().trim().max(240).optional(),
    detailLevel: z.enum(['auto', 'high']).optional().default('high'),
    diagramType: diagramTypeSchema.optional(),
  }),
  z.object({
    source: z.literal('text'),
    content: z
      .string()
      .trim()
      .min(TEXT_FLOWCHART_MIN_CHARS, 'TEXT_TOO_SHORT')
      .max(TEXT_FLOWCHART_MAX_CHARS, 'TEXT_TOO_LONG'),
    docId: z.string().uuid().optional(),
    shareToken: z.string().max(64).nullable().optional(),
    workspaceType: z.enum(['personal', 'organization']).optional(),
    workspaceId: z.string().trim().min(1).max(36).optional(),
    hint: z.string().trim().max(240).optional(),
    diagramType: diagramTypeSchema.optional(),
  }),
]);
