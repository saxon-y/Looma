import type { ArrowType, EdgeRouteType, LineStyle } from './types.js';
import type { CanvasToolId, NodeKind } from './node-kinds.js';

export const DIAGRAM_TYPES = [
  'flowchart',
  'whiteboard',
  'swimlane',
  'mindmap',
  'orgchart',
  'uml',
  'er',
  'bpmn',
  'gantt',
] as const;

export type DiagramType = (typeof DIAGRAM_TYPES)[number];

export type DiagramToolGroup = 'select' | 'draw' | 'shape' | 'insert' | 'collab';

export interface DiagramTypeSpec {
  id: DiagramType;
  enabled: boolean;
  untitledTitleKey:
    | 'untitledFlowchart'
    | 'untitledWhiteboard'
    | 'untitledSwimlane'
    | 'untitledMindmap'
    | 'untitledOrgchart'
    | 'untitledUml'
    | 'untitledEr'
    | 'untitledBpmn'
    | 'untitledGantt';
  defaultEdge: {
    routeType: EdgeRouteType;
    endArrow: ArrowType;
    startArrow: ArrowType;
    lineStyle: LineStyle;
  };
  primaryTools: CanvasToolId[];
  moreTools: Array<{ id: CanvasToolId; group: DiagramToolGroup }>;
  allowedNodeKinds: NodeKind[];
  allowedTools: CanvasToolId[];
  shortcuts: Partial<Record<string, CanvasToolId>>;
  libraryItemIds: string[];
  seed: 'empty' | 'mindmap' | 'orgchart' | 'swimlane' | 'gantt';
  features: {
    quickExtend: boolean;
    aiDiagram: boolean;
    sampleTemplate: boolean;
    treeKeys: boolean;
  };
}

const MEDIA_KINDS: NodeKind[] = ['text', 'frame', 'image', 'embed', 'freedraw', 'line', 'sticky', 'ellipse', 'rect'];

function allowedFrom(primary: CanvasToolId[], more: Array<{ id: CanvasToolId }>, extra: NodeKind[] = []): {
  allowedTools: CanvasToolId[];
  allowedNodeKinds: NodeKind[];
} {
  const tools = new Set<CanvasToolId>(['select', 'comment', ...primary, ...more.map((item) => item.id)]);
  const kinds = new Set<NodeKind>(extra);
  for (const tool of tools) {
    if (
      tool !== 'select' &&
      tool !== 'pan' &&
      tool !== 'connector' &&
      tool !== 'comment' &&
      tool !== 'lasso' &&
      tool !== 'eraser' &&
      tool !== 'laser' &&
      tool !== 'bucket' &&
      tool !== 'library'
    ) {
      kinds.add(tool as NodeKind);
    }
  }
  kinds.add('freedraw');
  kinds.add('line');
  kinds.add('image');
  kinds.add('embed');
  return { allowedTools: Array.from(tools), allowedNodeKinds: Array.from(kinds) };
}

const FLOW_PRIMARY: CanvasToolId[] = ['connector', 'startEnd', 'process', 'decision', 'text', 'frame'];
const FLOW_MORE: Array<{ id: CanvasToolId; group: DiagramToolGroup }> = [
  { id: 'lasso', group: 'select' },
  { id: 'pan', group: 'select' },
  { id: 'line', group: 'draw' },
  { id: 'freedraw', group: 'draw' },
  { id: 'eraser', group: 'draw' },
  { id: 'bucket', group: 'draw' },
  { id: 'io', group: 'shape' },
  { id: 'subprocess', group: 'shape' },
  { id: 'ellipse', group: 'shape' },
  { id: 'sticky', group: 'shape' },
  { id: 'image', group: 'insert' },
  { id: 'embed', group: 'insert' },
  { id: 'library', group: 'insert' },
  { id: 'laser', group: 'collab' },
];

const WHITEBOARD_PRIMARY: CanvasToolId[] = ['sticky', 'rect', 'ellipse', 'text', 'freedraw', 'connector', 'image'];
const WHITEBOARD_MORE: Array<{ id: CanvasToolId; group: DiagramToolGroup }> = [
  { id: 'lasso', group: 'select' },
  { id: 'pan', group: 'select' },
  { id: 'line', group: 'draw' },
  { id: 'eraser', group: 'draw' },
  { id: 'bucket', group: 'draw' },
  { id: 'laser', group: 'collab' },
  { id: 'decision', group: 'shape' },
  { id: 'frame', group: 'shape' },
  { id: 'embed', group: 'insert' },
  { id: 'library', group: 'insert' },
];

const SWIM_PRIMARY: CanvasToolId[] = ['connector', 'lane', 'process', 'decision', 'text', 'pool'];
const SWIM_MORE: Array<{ id: CanvasToolId; group: DiagramToolGroup }> = [
  ...FLOW_MORE.filter((item) => item.id !== 'subprocess'),
  { id: 'startEnd', group: 'shape' },
  { id: 'subprocess', group: 'shape' },
];

const MIND_PRIMARY: CanvasToolId[] = ['topic', 'connector', 'text'];
const MIND_MORE: Array<{ id: CanvasToolId; group: DiagramToolGroup }> = [
  { id: 'lasso', group: 'select' },
  { id: 'pan', group: 'select' },
  { id: 'sticky', group: 'shape' },
  { id: 'frame', group: 'shape' },
  { id: 'image', group: 'insert' },
  { id: 'library', group: 'insert' },
  { id: 'laser', group: 'collab' },
];

const ORG_PRIMARY: CanvasToolId[] = ['orgPerson', 'connector', 'text'];
const ORG_MORE: Array<{ id: CanvasToolId; group: DiagramToolGroup }> = [
  { id: 'lasso', group: 'select' },
  { id: 'pan', group: 'select' },
  { id: 'frame', group: 'shape' },
  { id: 'image', group: 'insert' },
  { id: 'library', group: 'insert' },
  { id: 'laser', group: 'collab' },
];

const UML_PRIMARY: CanvasToolId[] = ['umlClass', 'umlActor', 'umlUseCase', 'connector', 'umlNote', 'text'];
const UML_MORE: Array<{ id: CanvasToolId; group: DiagramToolGroup }> = [
  { id: 'lasso', group: 'select' },
  { id: 'pan', group: 'select' },
  { id: 'umlPackage', group: 'shape' },
  { id: 'umlComponent', group: 'shape' },
  { id: 'frame', group: 'shape' },
  { id: 'image', group: 'insert' },
  { id: 'library', group: 'insert' },
  { id: 'laser', group: 'collab' },
];

const ER_PRIMARY: CanvasToolId[] = ['erEntity', 'erAttribute', 'erRelation', 'connector', 'text'];
const ER_MORE: Array<{ id: CanvasToolId; group: DiagramToolGroup }> = [
  { id: 'lasso', group: 'select' },
  { id: 'pan', group: 'select' },
  { id: 'frame', group: 'shape' },
  { id: 'image', group: 'insert' },
  { id: 'library', group: 'insert' },
  { id: 'laser', group: 'collab' },
];

const BPMN_PRIMARY: CanvasToolId[] = ['bpmnStart', 'bpmnTask', 'bpmnGateway', 'bpmnEnd', 'connector', 'text'];
const BPMN_MORE: Array<{ id: CanvasToolId; group: DiagramToolGroup }> = [
  { id: 'lasso', group: 'select' },
  { id: 'pan', group: 'select' },
  { id: 'bpmnParallel', group: 'shape' },
  { id: 'bpmnEvent', group: 'shape' },
  { id: 'pool', group: 'shape' },
  { id: 'lane', group: 'shape' },
  { id: 'frame', group: 'shape' },
  { id: 'image', group: 'insert' },
  { id: 'library', group: 'insert' },
  { id: 'laser', group: 'collab' },
];

const GANTT_PRIMARY: CanvasToolId[] = ['ganttTask', 'ganttMilestone', 'ganttAxis', 'text'];
const GANTT_MORE: Array<{ id: CanvasToolId; group: DiagramToolGroup }> = [
  { id: 'lasso', group: 'select' },
  { id: 'pan', group: 'select' },
  { id: 'frame', group: 'shape' },
  { id: 'connector', group: 'shape' },
  { id: 'image', group: 'insert' },
  { id: 'library', group: 'insert' },
  { id: 'laser', group: 'collab' },
];

function spec(
  partial: Omit<DiagramTypeSpec, 'allowedTools' | 'allowedNodeKinds' | 'enabled'> & {
    extraKinds?: NodeKind[];
  },
): DiagramTypeSpec {
  const allowed = allowedFrom(partial.primaryTools, partial.moreTools, [
    ...MEDIA_KINDS,
    ...(partial.extraKinds ?? []),
  ]);
  return {
    ...partial,
    enabled: true,
    allowedTools: allowed.allowedTools,
    allowedNodeKinds: allowed.allowedNodeKinds,
  };
}

export const DIAGRAM_TYPE_SPECS: Record<DiagramType, DiagramTypeSpec> = {
  flowchart: spec({
    id: 'flowchart',
    untitledTitleKey: 'untitledFlowchart',
    defaultEdge: { routeType: 'smoothstep', endArrow: 'arrowClosed', startArrow: 'none', lineStyle: 'solid' },
    primaryTools: FLOW_PRIMARY,
    moreTools: FLOW_MORE,
    extraKinds: ['startEnd', 'process', 'decision', 'io', 'subprocess'],
    shortcuts: {
      v: 'select',
      'shift+v': 'lasso',
      h: 'pan',
      l: 'connector',
      'shift+l': 'line',
      c: 'comment',
      r: 'process',
      d: 'decision',
      o: 'startEnd',
      'shift+o': 'ellipse',
      t: 'text',
      f: 'frame',
      n: 'sticky',
      p: 'freedraw',
      e: 'eraser',
      k: 'laser',
      b: 'bucket',
      i: 'image',
    },
    libraryItemIds: ['lib-start-end', 'lib-decision'],
    seed: 'empty',
    features: { quickExtend: true, aiDiagram: true, sampleTemplate: true, treeKeys: false },
  }),
  whiteboard: spec({
    id: 'whiteboard',
    untitledTitleKey: 'untitledWhiteboard',
    defaultEdge: { routeType: 'straight', endArrow: 'arrowClosed', startArrow: 'none', lineStyle: 'solid' },
    primaryTools: WHITEBOARD_PRIMARY,
    moreTools: WHITEBOARD_MORE,
    extraKinds: ['rect', 'ellipse', 'sticky', 'decision'],
    shortcuts: {
      v: 'select',
      'shift+v': 'lasso',
      h: 'pan',
      n: 'sticky',
      r: 'rect',
      o: 'ellipse',
      t: 'text',
      p: 'freedraw',
      l: 'connector',
      'shift+l': 'line',
      i: 'image',
      d: 'decision',
      f: 'frame',
      e: 'eraser',
      k: 'laser',
      b: 'bucket',
      c: 'comment',
    },
    libraryItemIds: ['lib-sticky', 'lib-rect'],
    seed: 'empty',
    features: { quickExtend: false, aiDiagram: true, sampleTemplate: false, treeKeys: false },
  }),
  swimlane: spec({
    id: 'swimlane',
    untitledTitleKey: 'untitledSwimlane',
    defaultEdge: { routeType: 'smoothstep', endArrow: 'arrowClosed', startArrow: 'none', lineStyle: 'solid' },
    primaryTools: SWIM_PRIMARY,
    moreTools: SWIM_MORE,
    extraKinds: ['pool', 'lane', 'startEnd', 'process', 'decision', 'io', 'subprocess'],
    shortcuts: {
      v: 'select',
      'shift+v': 'lasso',
      h: 'pan',
      l: 'connector',
      r: 'process',
      d: 'decision',
      t: 'text',
      f: 'lane',
      o: 'startEnd',
      n: 'sticky',
      p: 'freedraw',
      e: 'eraser',
      k: 'laser',
      c: 'comment',
      i: 'image',
    },
    libraryItemIds: ['lib-swimlane', 'lib-decision'],
    seed: 'swimlane',
    features: { quickExtend: true, aiDiagram: true, sampleTemplate: false, treeKeys: false },
  }),
  mindmap: spec({
    id: 'mindmap',
    untitledTitleKey: 'untitledMindmap',
    defaultEdge: { routeType: 'bezier', endArrow: 'none', startArrow: 'none', lineStyle: 'solid' },
    primaryTools: MIND_PRIMARY,
    moreTools: MIND_MORE,
    extraKinds: ['topic'],
    shortcuts: {
      v: 'select',
      h: 'pan',
      t: 'topic',
      l: 'connector',
      n: 'sticky',
      f: 'frame',
      i: 'image',
      k: 'laser',
      c: 'comment',
    },
    libraryItemIds: ['lib-topic'],
    seed: 'mindmap',
    features: { quickExtend: true, aiDiagram: true, sampleTemplate: false, treeKeys: true },
  }),
  orgchart: spec({
    id: 'orgchart',
    untitledTitleKey: 'untitledOrgchart',
    defaultEdge: { routeType: 'smoothstep', endArrow: 'none', startArrow: 'none', lineStyle: 'solid' },
    primaryTools: ORG_PRIMARY,
    moreTools: ORG_MORE,
    extraKinds: ['orgPerson'],
    shortcuts: {
      v: 'select',
      h: 'pan',
      r: 'orgPerson',
      l: 'connector',
      t: 'text',
      f: 'frame',
      i: 'image',
      k: 'laser',
      c: 'comment',
    },
    libraryItemIds: ['lib-org-person'],
    seed: 'orgchart',
    features: { quickExtend: true, aiDiagram: true, sampleTemplate: false, treeKeys: true },
  }),
  uml: spec({
    id: 'uml',
    untitledTitleKey: 'untitledUml',
    defaultEdge: { routeType: 'straight', endArrow: 'arrowOpen', startArrow: 'none', lineStyle: 'solid' },
    primaryTools: UML_PRIMARY,
    moreTools: UML_MORE,
    extraKinds: ['umlClass', 'umlActor', 'umlUseCase', 'umlPackage', 'umlNote', 'umlComponent'],
    shortcuts: {
      v: 'select',
      h: 'pan',
      r: 'umlClass',
      a: 'umlActor',
      o: 'umlUseCase',
      n: 'umlNote',
      l: 'connector',
      t: 'text',
      f: 'umlPackage',
      i: 'image',
      k: 'laser',
      c: 'comment',
    },
    libraryItemIds: ['lib-uml-class', 'lib-uml-usecase'],
    seed: 'empty',
    features: { quickExtend: false, aiDiagram: true, sampleTemplate: false, treeKeys: false },
  }),
  er: spec({
    id: 'er',
    untitledTitleKey: 'untitledEr',
    defaultEdge: { routeType: 'straight', endArrow: 'none', startArrow: 'none', lineStyle: 'solid' },
    primaryTools: ER_PRIMARY,
    moreTools: ER_MORE,
    extraKinds: ['erEntity', 'erAttribute', 'erRelation'],
    shortcuts: {
      v: 'select',
      h: 'pan',
      r: 'erEntity',
      o: 'erAttribute',
      d: 'erRelation',
      l: 'connector',
      t: 'text',
      f: 'frame',
      i: 'image',
      k: 'laser',
      c: 'comment',
    },
    libraryItemIds: ['lib-er-entity'],
    seed: 'empty',
    features: { quickExtend: false, aiDiagram: true, sampleTemplate: false, treeKeys: false },
  }),
  bpmn: spec({
    id: 'bpmn',
    untitledTitleKey: 'untitledBpmn',
    defaultEdge: { routeType: 'smoothstep', endArrow: 'arrowClosed', startArrow: 'none', lineStyle: 'solid' },
    primaryTools: BPMN_PRIMARY,
    moreTools: BPMN_MORE,
    extraKinds: ['bpmnStart', 'bpmnEnd', 'bpmnTask', 'bpmnGateway', 'bpmnParallel', 'bpmnEvent', 'pool', 'lane'],
    shortcuts: {
      v: 'select',
      h: 'pan',
      o: 'bpmnStart',
      r: 'bpmnTask',
      d: 'bpmnGateway',
      'shift+o': 'bpmnEnd',
      l: 'connector',
      t: 'text',
      f: 'lane',
      i: 'image',
      k: 'laser',
      c: 'comment',
    },
    libraryItemIds: ['lib-bpmn-task'],
    seed: 'empty',
    features: { quickExtend: true, aiDiagram: true, sampleTemplate: false, treeKeys: false },
  }),
  gantt: spec({
    id: 'gantt',
    untitledTitleKey: 'untitledGantt',
    defaultEdge: { routeType: 'straight', endArrow: 'arrowClosed', startArrow: 'none', lineStyle: 'solid' },
    primaryTools: GANTT_PRIMARY,
    moreTools: GANTT_MORE,
    extraKinds: ['ganttTask', 'ganttMilestone', 'ganttAxis'],
    shortcuts: {
      v: 'select',
      h: 'pan',
      r: 'ganttTask',
      m: 'ganttMilestone',
      f: 'ganttAxis',
      t: 'text',
      l: 'connector',
      i: 'image',
      k: 'laser',
      c: 'comment',
    },
    libraryItemIds: ['lib-gantt-task'],
    seed: 'gantt',
    features: { quickExtend: false, aiDiagram: true, sampleTemplate: false, treeKeys: false },
  }),
};

export function isDiagramType(value: unknown): value is DiagramType {
  return typeof value === 'string' && (DIAGRAM_TYPES as readonly string[]).includes(value);
}

export function getDiagramTypeSpec(type: DiagramType): DiagramTypeSpec {
  return DIAGRAM_TYPE_SPECS[type];
}

export function enabledDiagramTypes(): DiagramTypeSpec[] {
  return DIAGRAM_TYPES.map((id) => DIAGRAM_TYPE_SPECS[id]).filter((spec) => spec.enabled);
}

export function diagramTypeOrDefault(value: unknown): DiagramType {
  return isDiagramType(value) ? value : 'flowchart';
}

export function shortcutKey(event: { key: string; shiftKey: boolean }): string {
  const key = event.key.toLowerCase();
  return event.shiftKey ? `shift+${key}` : key;
}

export function resolveDiagramShortcut(
  diagramType: DiagramType,
  event: { key: string; shiftKey: boolean },
): CanvasToolId | null {
  const spec = DIAGRAM_TYPE_SPECS[diagramType];
  const tool = spec.shortcuts[shortcutKey(event)] ?? null;
  if (!tool) return null;
  if (!spec.allowedTools.includes(tool) && tool !== 'select' && tool !== 'comment') return null;
  return tool;
}
