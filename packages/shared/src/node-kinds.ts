import type { TextAlign } from './types.js';

export type NodeKind =
  | 'startEnd'
  | 'process'
  | 'decision'
  | 'io'
  | 'subprocess'
  | 'text'
  | 'frame'
  | 'rect'
  | 'ellipse'
  | 'sticky'
  | 'image'
  | 'embed'
  | 'freedraw'
  | 'line'
  | 'pool'
  | 'lane'
  | 'topic'
  | 'orgPerson'
  | 'umlClass'
  | 'umlActor'
  | 'umlUseCase'
  | 'umlPackage'
  | 'umlNote'
  | 'umlComponent'
  | 'erEntity'
  | 'erAttribute'
  | 'erRelation'
  | 'bpmnStart'
  | 'bpmnEnd'
  | 'bpmnTask'
  | 'bpmnGateway'
  | 'bpmnParallel'
  | 'bpmnEvent'
  | 'ganttTask'
  | 'ganttMilestone'
  | 'ganttAxis';

export type NodeRenderKind =
  | 'capsule'
  | 'rect'
  | 'diamond'
  | 'parallelogram'
  | 'subprocess'
  | 'ellipse'
  | 'sticky'
  | 'text'
  | 'frame'
  | 'image'
  | 'embed'
  | 'freedraw'
  | 'line'
  | 'pool'
  | 'lane'
  | 'topic'
  | 'orgPerson'
  | 'umlClass'
  | 'umlActor'
  | 'umlPackage'
  | 'umlNote'
  | 'umlComponent'
  | 'erEntity'
  | 'bpmnEvent'
  | 'bpmnEnd'
  | 'bpmnGateway'
  | 'bpmnParallel'
  | 'ganttTask'
  | 'ganttMilestone'
  | 'ganttAxis';

export type NodeCategory =
  | 'flowchart'
  | 'shape'
  | 'annotation'
  | 'media'
  | 'draw'
  | 'swimlane'
  | 'mindmap'
  | 'orgchart'
  | 'uml'
  | 'er'
  | 'bpmn'
  | 'gantt';

export interface NodeKindSpec {
  kind: NodeKind;
  category: NodeCategory;
  defaults: {
    width: number;
    height: number;
    minWidth: number;
    minHeight: number;
    text: boolean;
    fill: string;
    stroke: string;
    textColor: string;
    lineStyle: 'solid' | 'dashed';
    textAlign: TextAlign;
    fontSize: number;
    zIndexBase: number;
  };
  interaction: {
    placeable: boolean;
    connectable: boolean;
    resizable: boolean;
    quickExtend: boolean;
    autoGrowText: boolean;
    keepAspectOnShift: boolean;
    container: boolean;
  };
  render: NodeRenderKind;
}

const WHITE = '#FFFFFF';
const INK = '#1F2937';

function kindSpec(
  kind: NodeKind,
  category: NodeCategory,
  render: NodeRenderKind,
  defaults: Partial<NodeKindSpec['defaults']> &
    Pick<NodeKindSpec['defaults'], 'width' | 'height'>,
  interaction: Partial<NodeKindSpec['interaction']> = {},
): NodeKindSpec {
  const container = interaction.container ?? (render === 'frame' || render === 'pool' || render === 'lane' || render === 'ganttAxis');
  return {
    kind,
    category,
    render,
    defaults: {
      minWidth: defaults.minWidth ?? 48,
      minHeight: defaults.minHeight ?? 32,
      text: defaults.text ?? true,
      fill: defaults.fill ?? WHITE,
      stroke: defaults.stroke ?? INK,
      textColor: defaults.textColor ?? INK,
      lineStyle: defaults.lineStyle ?? 'solid',
      textAlign: defaults.textAlign ?? 'center',
      fontSize: defaults.fontSize ?? 14,
      zIndexBase: defaults.zIndexBase ?? (container ? 0 : 10),
      width: defaults.width,
      height: defaults.height,
    },
    interaction: {
      placeable: interaction.placeable ?? true,
      connectable: interaction.connectable ?? !container,
      resizable: interaction.resizable ?? true,
      quickExtend: interaction.quickExtend ?? false,
      autoGrowText: interaction.autoGrowText ?? true,
      keepAspectOnShift: interaction.keepAspectOnShift ?? false,
      container,
    },
  };
}

export const NODE_KIND_SPECS: Record<NodeKind, NodeKindSpec> = {
  startEnd: kindSpec('startEnd', 'flowchart', 'capsule', { width: 148, height: 46 }, { quickExtend: true, autoGrowText: false }),
  process: kindSpec('process', 'flowchart', 'rect', { width: 168, height: 54 }, { quickExtend: true }),
  decision: kindSpec(
    'decision',
    'flowchart',
    'diamond',
    { width: 156, height: 96, minWidth: 72, minHeight: 56, fill: '#FEFCE8', stroke: '#CA8A04', textColor: '#713F12' },
    { quickExtend: true, autoGrowText: false },
  ),
  io: kindSpec(
    'io',
    'flowchart',
    'parallelogram',
    { width: 168, height: 54, fill: '#EFF6FF', stroke: '#3B82F6', textColor: '#1E3A8A' },
    { quickExtend: true },
  ),
  subprocess: kindSpec(
    'subprocess',
    'flowchart',
    'subprocess',
    { width: 176, height: 56, fill: '#F3F4F6', stroke: '#4B5563' },
    { quickExtend: true },
  ),
  text: kindSpec(
    'text',
    'annotation',
    'text',
    { width: 140, height: 36, fill: 'transparent', stroke: 'transparent', textColor: '#374151' },
    { connectable: false, quickExtend: false },
  ),
  frame: kindSpec(
    'frame',
    'annotation',
    'frame',
    {
      width: 420,
      height: 280,
      minWidth: 200,
      minHeight: 140,
      fill: 'rgba(255,255,255,0.45)',
      stroke: '#CBD5E1',
      textColor: '#64748B',
      lineStyle: 'dashed',
      textAlign: 'left',
      fontSize: 12,
    },
    { connectable: false, autoGrowText: false, container: true },
  ),
  rect: kindSpec('rect', 'shape', 'rect', { width: 168, height: 54 }, { quickExtend: false }),
  ellipse: kindSpec('ellipse', 'shape', 'ellipse', { width: 148, height: 88 }),
  sticky: kindSpec(
    'sticky',
    'annotation',
    'sticky',
    {
      width: 180,
      height: 180,
      minWidth: 80,
      minHeight: 80,
      fill: '#FEFCE8',
      stroke: '#CA8A04',
      textColor: '#713F12',
      textAlign: 'left',
    },
  ),
  image: kindSpec(
    'image',
    'media',
    'image',
    { width: 280, height: 180, text: false, fill: '#F3F4F6', stroke: '#CBD5E1', textColor: '#4B5563' },
    { placeable: false, connectable: false, autoGrowText: false },
  ),
  embed: kindSpec(
    'embed',
    'media',
    'embed',
    { width: 360, height: 220, text: false, fill: WHITE, stroke: '#CBD5E1', textColor: '#4B5563' },
    { placeable: false, connectable: false, autoGrowText: false },
  ),
  freedraw: kindSpec(
    'freedraw',
    'draw',
    'freedraw',
    { width: 40, height: 40, text: false, fill: 'transparent' },
    { placeable: false, connectable: false, resizable: false, autoGrowText: false },
  ),
  line: kindSpec(
    'line',
    'draw',
    'line',
    { width: 120, height: 24, text: false, fill: 'transparent' },
    { placeable: false, connectable: false, resizable: false, autoGrowText: false },
  ),
  pool: kindSpec(
    'pool',
    'swimlane',
    'pool',
    {
      width: 860,
      height: 420,
      minWidth: 320,
      minHeight: 180,
      fill: 'rgba(255,255,255,0.55)',
      stroke: '#94A3B8',
      textColor: '#334155',
      textAlign: 'left',
      fontSize: 13,
    },
    { connectable: false, autoGrowText: false, container: true },
  ),
  lane: kindSpec(
    'lane',
    'swimlane',
    'lane',
    {
      width: 820,
      height: 160,
      minWidth: 240,
      minHeight: 96,
      fill: 'rgba(248,250,252,0.7)',
      stroke: '#CBD5E1',
      textColor: '#475569',
      textAlign: 'left',
      fontSize: 12,
    },
    { connectable: false, autoGrowText: false, container: true },
  ),
  topic: kindSpec(
    'topic',
    'mindmap',
    'topic',
    { width: 148, height: 44, fill: '#EFF6FF', stroke: '#3B82F6', textColor: '#1E3A8A' },
    { quickExtend: true },
  ),
  orgPerson: kindSpec(
    'orgPerson',
    'orgchart',
    'orgPerson',
    { width: 168, height: 72, fill: WHITE, stroke: INK },
    { quickExtend: true },
  ),
  umlClass: kindSpec(
    'umlClass',
    'uml',
    'umlClass',
    { width: 188, height: 120, textAlign: 'left', fill: WHITE },
    { autoGrowText: true },
  ),
  umlActor: kindSpec('umlActor', 'uml', 'umlActor', { width: 72, height: 112, fill: 'transparent' }, { autoGrowText: false }),
  umlUseCase: kindSpec('umlUseCase', 'uml', 'ellipse', { width: 168, height: 72 }),
  umlPackage: kindSpec(
    'umlPackage',
    'uml',
    'umlPackage',
    { width: 240, height: 160, minWidth: 140, minHeight: 100, textAlign: 'left', fill: 'rgba(255,255,255,0.7)' },
    { container: true, connectable: true, autoGrowText: false },
  ),
  umlNote: kindSpec(
    'umlNote',
    'uml',
    'umlNote',
    { width: 160, height: 88, textAlign: 'left', fill: '#FEFCE8', stroke: '#CA8A04', textColor: '#713F12' },
  ),
  umlComponent: kindSpec('umlComponent', 'uml', 'umlComponent', { width: 176, height: 72 }),
  erEntity: kindSpec('erEntity', 'er', 'erEntity', { width: 168, height: 64, fill: '#EFF6FF', stroke: '#3B82F6', textColor: '#1E3A8A' }),
  erAttribute: kindSpec('erAttribute', 'er', 'ellipse', { width: 132, height: 56 }),
  erRelation: kindSpec(
    'erRelation',
    'er',
    'diamond',
    { width: 140, height: 88, minWidth: 72, minHeight: 56, fill: '#FEFCE8', stroke: '#CA8A04', textColor: '#713F12' },
    { autoGrowText: false },
  ),
  bpmnStart: kindSpec('bpmnStart', 'bpmn', 'bpmnEvent', { width: 56, height: 56, minWidth: 40, minHeight: 40 }, { autoGrowText: false, keepAspectOnShift: true }),
  bpmnEnd: kindSpec('bpmnEnd', 'bpmn', 'bpmnEnd', { width: 56, height: 56, minWidth: 40, minHeight: 40 }, { autoGrowText: false, keepAspectOnShift: true }),
  bpmnTask: kindSpec('bpmnTask', 'bpmn', 'rect', { width: 168, height: 64 }, { quickExtend: true }),
  bpmnGateway: kindSpec(
    'bpmnGateway',
    'bpmn',
    'bpmnGateway',
    { width: 72, height: 72, minWidth: 48, minHeight: 48, fill: '#FEFCE8', stroke: '#CA8A04', textColor: '#713F12' },
    { autoGrowText: false, keepAspectOnShift: true },
  ),
  bpmnParallel: kindSpec(
    'bpmnParallel',
    'bpmn',
    'bpmnParallel',
    { width: 72, height: 72, minWidth: 48, minHeight: 48, fill: '#F0FDF4', stroke: '#16A34A', textColor: '#14532D' },
    { autoGrowText: false, keepAspectOnShift: true },
  ),
  bpmnEvent: kindSpec('bpmnEvent', 'bpmn', 'bpmnEvent', { width: 56, height: 56, minWidth: 40, minHeight: 40, fill: '#F8FAFC' }, { autoGrowText: false, keepAspectOnShift: true }),
  ganttTask: kindSpec(
    'ganttTask',
    'gantt',
    'ganttTask',
    { width: 240, height: 36, minWidth: 48, minHeight: 28, fill: '#DBEAFE', stroke: '#3B82F6', textColor: '#1E3A8A', textAlign: 'left' },
    { connectable: false, autoGrowText: false },
  ),
  ganttMilestone: kindSpec(
    'ganttMilestone',
    'gantt',
    'ganttMilestone',
    { width: 28, height: 28, minWidth: 20, minHeight: 20, fill: '#FEF3C7', stroke: '#D97706', textColor: '#92400E' },
    { connectable: false, autoGrowText: false, keepAspectOnShift: true },
  ),
  ganttAxis: kindSpec(
    'ganttAxis',
    'gantt',
    'ganttAxis',
    {
      width: 720,
      height: 48,
      minWidth: 320,
      minHeight: 40,
      fill: '#F8FAFC',
      stroke: '#CBD5E1',
      textColor: '#475569',
      textAlign: 'left',
      fontSize: 12,
    },
    { connectable: false, autoGrowText: false, container: true },
  ),
};

export const NODE_KINDS = Object.keys(NODE_KIND_SPECS) as NodeKind[];

export function isNodeKind(value: unknown): value is NodeKind {
  return typeof value === 'string' && value in NODE_KIND_SPECS;
}

export function getNodeKindSpec(kind: NodeKind | string): NodeKindSpec {
  return isNodeKind(kind) ? NODE_KIND_SPECS[kind] : NODE_KIND_SPECS.process;
}

export function nodeKindOrFallback(value: unknown, fallback: NodeKind = 'process'): NodeKind {
  return isNodeKind(value) ? value : fallback;
}

export const PLACEABLE_NODE_KINDS: NodeKind[] = NODE_KINDS.filter(
  (kind) => NODE_KIND_SPECS[kind].interaction.placeable,
);

export type CanvasToolId =
  | 'select'
  | 'pan'
  | 'connector'
  | 'comment'
  | 'lasso'
  | 'line'
  | 'freedraw'
  | 'eraser'
  | 'laser'
  | 'bucket'
  | 'image'
  | 'embed'
  | 'library'
  | NodeKind;

export interface CanvasToolSpec {
  id: CanvasToolId;
  nodeKind: NodeKind | null;
  needsEdit: boolean;
  needsComment: boolean;
  placeable: boolean;
  drawTool: boolean;
}

const BASE_TOOLS: CanvasToolSpec[] = [
  { id: 'select', nodeKind: null, needsEdit: false, needsComment: false, placeable: false, drawTool: false },
  { id: 'pan', nodeKind: null, needsEdit: false, needsComment: false, placeable: false, drawTool: false },
  { id: 'connector', nodeKind: null, needsEdit: true, needsComment: false, placeable: false, drawTool: false },
  { id: 'comment', nodeKind: null, needsEdit: false, needsComment: true, placeable: false, drawTool: false },
  { id: 'lasso', nodeKind: null, needsEdit: true, needsComment: false, placeable: false, drawTool: true },
  { id: 'line', nodeKind: 'line', needsEdit: true, needsComment: false, placeable: false, drawTool: true },
  { id: 'freedraw', nodeKind: 'freedraw', needsEdit: true, needsComment: false, placeable: false, drawTool: true },
  { id: 'eraser', nodeKind: null, needsEdit: true, needsComment: false, placeable: false, drawTool: true },
  { id: 'laser', nodeKind: null, needsEdit: false, needsComment: false, placeable: false, drawTool: true },
  { id: 'bucket', nodeKind: null, needsEdit: true, needsComment: false, placeable: false, drawTool: true },
  { id: 'image', nodeKind: 'image', needsEdit: true, needsComment: false, placeable: false, drawTool: false },
  { id: 'embed', nodeKind: 'embed', needsEdit: true, needsComment: false, placeable: false, drawTool: false },
  { id: 'library', nodeKind: null, needsEdit: true, needsComment: false, placeable: false, drawTool: false },
];

export const CANVAS_TOOL_SPECS: Record<string, CanvasToolSpec> = Object.fromEntries([
  ...BASE_TOOLS.map((tool) => [tool.id, tool]),
  ...NODE_KINDS.map((kind) => {
    const spec = NODE_KIND_SPECS[kind];
    return [
      kind,
      {
        id: kind,
        nodeKind: kind,
        needsEdit: true,
        needsComment: false,
        placeable: spec.interaction.placeable,
        drawTool: spec.category === 'draw',
      } satisfies CanvasToolSpec,
    ];
  }),
]);

export function getCanvasToolSpec(id: string): CanvasToolSpec | null {
  return CANVAS_TOOL_SPECS[id] ?? null;
}

export function isPlaceableTool(id: string): boolean {
  return Boolean(CANVAS_TOOL_SPECS[id]?.placeable);
}

export function isDrawTool(id: string): boolean {
  return Boolean(CANVAS_TOOL_SPECS[id]?.drawTool);
}
