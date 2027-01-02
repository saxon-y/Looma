import { getDiagramTypeSpec, type DiagramType } from './diagram-types.js';
import { layoutTreeDiagram } from './tree-layout.js';
import { createNodeModel } from './create-model.js';
import { getNodeKindSpec, isNodeKind, type NodeKind } from './node-kinds.js';
import type { AppLocale } from './locale.js';
import type { FlowEdgeModel, FlowNodeModel, HandlePosition } from './types.js';
import type { NormalizedSketchResult } from './sketch-normalizer.js';

export const AI_NODE_KINDS = [
  'startEnd',
  'process',
  'decision',
  'io',
  'subprocess',
  'text',
  'frame',
  'rect',
  'ellipse',
  'sticky',
  'pool',
  'lane',
  'topic',
  'orgPerson',
  'umlClass',
  'umlActor',
  'umlUseCase',
  'umlPackage',
  'umlNote',
  'umlComponent',
  'erEntity',
  'erAttribute',
  'erRelation',
  'bpmnStart',
  'bpmnEnd',
  'bpmnTask',
  'bpmnGateway',
  'bpmnParallel',
  'bpmnEvent',
  'ganttTask',
  'ganttMilestone',
  'ganttAxis',
] as const satisfies readonly NodeKind[];

export type AiNodeKind = (typeof AI_NODE_KINDS)[number];

const AI_KIND_SET = new Set<string>(AI_NODE_KINDS);

const FALLBACK_KIND: Record<DiagramType, AiNodeKind> = {
  flowchart: 'process',
  whiteboard: 'sticky',
  swimlane: 'process',
  mindmap: 'topic',
  orgchart: 'orgPerson',
  uml: 'umlClass',
  er: 'erEntity',
  bpmn: 'bpmnTask',
  gantt: 'ganttTask',
};

const KIND_ALIASES: Record<string, AiNodeKind> = {
  start: 'startEnd',
  end: 'startEnd',
  terminator: 'startEnd',
  rectangle: 'rect',
  box: 'process',
  diamond: 'decision',
  parallelogram: 'io',
  note: 'sticky',
  comment: 'text',
  group: 'frame',
  swimlane: 'lane',
  actor: 'umlActor',
  class: 'umlClass',
  usecase: 'umlUseCase',
  package: 'umlPackage',
  entity: 'erEntity',
  attribute: 'erAttribute',
  relation: 'erRelation',
  relationship: 'erRelation',
  task: 'bpmnTask',
  gateway: 'bpmnGateway',
  event: 'bpmnEvent',
  milestone: 'ganttMilestone',
  person: 'orgPerson',
  role: 'orgPerson',
};

export function isAiNodeKind(value: unknown): value is AiNodeKind {
  return typeof value === 'string' && AI_KIND_SET.has(value);
}

export function isAiContainerKind(type: string): boolean {
  return isNodeKind(type) && getNodeKindSpec(type).interaction.container;
}

export function aiKindsFor(diagramType: DiagramType): AiNodeKind[] {
  const allowed = new Set(getDiagramTypeSpec(diagramType).allowedNodeKinds);
  return AI_NODE_KINDS.filter((kind) => allowed.has(kind));
}

function looksLikeEnd(text: string): boolean {
  return /结束|終止|终点|完成|end|finish|done|fin\b/i.test(text);
}

export function coerceAiNodeKind(
  diagramType: DiagramType,
  rawType: string,
  text = '',
): AiNodeKind {
  const allowed = new Set(aiKindsFor(diagramType));
  const normalized = rawType.trim();
  const aliased = KIND_ALIASES[normalized.toLowerCase()] ?? normalized;
  let kind: AiNodeKind = isAiNodeKind(aliased) ? aliased : FALLBACK_KIND[diagramType];

  if (diagramType === 'bpmn' && (kind === 'startEnd' || kind === 'bpmnStart' || kind === 'bpmnEnd')) {
    kind = looksLikeEnd(text) || kind === 'bpmnEnd' ? 'bpmnEnd' : 'bpmnStart';
  }
  if (diagramType === 'whiteboard') {
    if (kind === 'process' || kind === 'subprocess' || kind === 'io') kind = 'rect';
    if (kind === 'startEnd') kind = 'ellipse';
  }
  if (diagramType === 'swimlane' && kind === 'frame') kind = 'lane';
  if (diagramType === 'uml' && kind === 'frame') kind = 'umlPackage';
  if (diagramType === 'uml' && (kind === 'process' || kind === 'rect')) kind = 'umlClass';
  if (diagramType === 'er' && (kind === 'process' || kind === 'rect')) kind = 'erEntity';
  if (diagramType === 'er' && kind === 'decision') kind = 'erRelation';
  if (diagramType === 'er' && (kind === 'ellipse' || kind === 'startEnd')) kind = 'erAttribute';
  if (diagramType === 'bpmn' && (kind === 'process' || kind === 'rect')) kind = 'bpmnTask';
  if (diagramType === 'bpmn' && kind === 'decision') kind = 'bpmnGateway';
  if (diagramType === 'bpmn' && kind === 'frame') kind = 'lane';
  if (diagramType === 'gantt' && (kind === 'process' || kind === 'rect')) kind = 'ganttTask';
  if (diagramType === 'mindmap' && kind !== 'text') kind = 'topic';
  if (diagramType === 'orgchart' && kind !== 'text') kind = 'orgPerson';

  return allowed.has(kind) ? kind : FALLBACK_KIND[diagramType];
}

export function adaptRawAiDiagram<
  T extends {
    nodes: Array<{ id: string; type: string; text: string; parentFrameId?: string | null }>;
  },
>(raw: T, diagramType: DiagramType): T {
  const nodes = raw.nodes.map((node) => ({
    ...node,
    type: coerceAiNodeKind(diagramType, node.type, node.text),
  }));
  const ids = new Set(nodes.map((node) => node.id));
  const containers = new Set(
    nodes.filter((node) => isAiContainerKind(node.type)).map((node) => node.id),
  );
  const pools = nodes.filter((node) => node.type === 'pool');
  return {
    ...raw,
    nodes: nodes.map((node) => {
      let parentFrameId =
        node.parentFrameId && ids.has(node.parentFrameId) && containers.has(node.parentFrameId)
          ? node.parentFrameId
          : null;
      if (
        !parentFrameId &&
        node.type === 'lane' &&
        pools.length === 1 &&
        (diagramType === 'swimlane' || diagramType === 'bpmn')
      ) {
        parentFrameId = pools[0].id;
      }
      return { ...node, parentFrameId };
    }),
  };
}

function treeHandles(direction: 'right' | 'down'): {
  sourceHandle: HandlePosition;
  targetHandle: HandlePosition;
} {
  return direction === 'down'
    ? { sourceHandle: 'bottom', targetHandle: 'top' }
    : { sourceHandle: 'right', targetHandle: 'left' };
}

function applyTypeEdges(
  edges: FlowEdgeModel[],
  diagramType: DiagramType,
): FlowEdgeModel[] {
  const defaults = getDiagramTypeSpec(diagramType).defaultEdge;
  const tree = diagramType === 'mindmap' || diagramType === 'orgchart';
  const handles = treeHandles(diagramType === 'orgchart' ? 'down' : 'right');
  return edges.map((edge) => ({
    ...edge,
    routeType: defaults.routeType,
    lineStyle: defaults.lineStyle,
    startArrow: defaults.startArrow,
    endArrow: defaults.endArrow,
    sourceHandle: tree ? handles.sourceHandle : edge.sourceHandle,
    targetHandle: tree ? handles.targetHandle : edge.targetHandle,
  }));
}

function layoutGantt(
  nodes: FlowNodeModel[],
  locale: AppLocale,
): FlowNodeModel[] {
  const axis =
    nodes.find((node) => node.type === 'ganttAxis') ??
    createNodeModel({
      kind: 'ganttAxis',
      locale,
      x: 80,
      y: 80,
      width: 720,
      height: 48,
    });
  const tasks = nodes.filter((node) => node.type !== 'ganttAxis');
  const laid: FlowNodeModel[] = [
    { ...axis, id: axis.id.startsWith('ai_') ? axis.id : 'ai_gantt_axis', x: 80, y: 80, width: 720, height: 48 },
  ];
  tasks.forEach((node, index) => {
    const y = 156 + index * 52;
    if (node.type === 'ganttMilestone') {
      laid.push({ ...node, x: 120 + index * 80, y, width: 28, height: 28, parentId: null });
      return;
    }
    if (node.type === 'text') {
      laid.push({ ...node, x: 80, y, parentId: null });
      return;
    }
    laid.push({
      ...node,
      type: node.type === 'ganttTask' ? 'ganttTask' : node.type,
      x: 120 + (index % 3) * 80,
      y,
      width: Math.max(node.width, 180),
      height: 36,
      parentId: null,
    });
  });
  return laid;
}

function ensureTreeRoot(
  nodes: FlowNodeModel[],
  edges: FlowEdgeModel[],
  diagramType: DiagramType,
  locale: AppLocale,
  title: string,
): { nodes: FlowNodeModel[]; edges: FlowEdgeModel[] } {
  if (diagramType !== 'mindmap' && diagramType !== 'orgchart') {
    return { nodes, edges };
  }
  const kind = diagramType === 'orgchart' ? 'orgPerson' : 'topic';
  const content = nodes.filter((node) => node.type === kind);
  if (content.length === 0) {
    const root = createNodeModel({
      kind,
      locale,
      x: 80,
      y: 80,
      text: title,
    });
    return { nodes: [{ ...root, id: 'ai_n_root' }, ...nodes], edges };
  }
  const incoming = new Set(edges.map((edge) => edge.target));
  const roots = content.filter((node) => !incoming.has(node.id));
  if (roots.length <= 1) return { nodes, edges };

  const root = createNodeModel({
    kind,
    locale,
    x: 80,
    y: 80,
    text: title,
  });
  const rootNode = { ...root, id: 'ai_n_root' };
  const extraEdges = roots.map((node, index) => ({
    id: `ai_e_root_${index + 1}`,
    source: rootNode.id,
    sourceHandle: (diagramType === 'orgchart' ? 'bottom' : 'right') as HandlePosition,
    target: node.id,
    targetHandle: (diagramType === 'orgchart' ? 'top' : 'left') as HandlePosition,
    routeType: getDiagramTypeSpec(diagramType).defaultEdge.routeType,
    lineStyle: getDiagramTypeSpec(diagramType).defaultEdge.lineStyle,
    stroke: '#4B5563',
    strokeWidth: 1.5 as const,
    startArrow: getDiagramTypeSpec(diagramType).defaultEdge.startArrow,
    endArrow: getDiagramTypeSpec(diagramType).defaultEdge.endArrow,
    label: '',
  }));
  return { nodes: [rootNode, ...nodes], edges: [...edges, ...extraEdges] };
}

export function finalizeAiDiagram(
  result: NormalizedSketchResult,
  diagramType: DiagramType,
  locale: AppLocale,
): NormalizedSketchResult {
  let nodes = result.nodes;
  let edges = applyTypeEdges(result.edges, diagramType);

  if (diagramType === 'gantt') {
    nodes = layoutGantt(nodes, locale);
    edges = [];
  } else if (diagramType === 'mindmap' || diagramType === 'orgchart') {
    const tree = ensureTreeRoot(nodes, edges, diagramType, locale, result.title);
    nodes = layoutTreeDiagram(tree.nodes, tree.edges, diagramType === 'orgchart' ? 'down' : 'right');
    edges = applyTypeEdges(tree.edges, diagramType);
  }

  const containerCount = nodes.filter((node) => isAiContainerKind(node.type)).length;
  return {
    ...result,
    diagramType,
    nodes,
    edges,
    stats: {
      nodeCount: nodes.filter((node) => !isAiContainerKind(node.type)).length,
      edgeCount: edges.length,
      frameCount: containerCount,
    },
  };
}

export function aiKindPromptLines(diagramType: DiagramType): string {
  return aiKindsFor(diagramType)
    .map((kind) => `   - "${kind}"`)
    .join('\n');
}
