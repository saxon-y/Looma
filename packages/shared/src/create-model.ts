import { createDefaultNodeStyle, normalizeNodeStyle } from './diagram-normalize.js';
import { getDiagramTypeSpec, type DiagramType } from './diagram-types.js';
import { localizedNodeDefaultText, type AppLocale } from './locale.js';
import { getNodeKindSpec, isNodeKind, type NodeKind } from './node-kinds.js';
import type { FlowEdgeModel, FlowNodeModel, FlowNodeStyle, HandlePosition } from './types.js';

export interface CreateNodeModelInput {
  kind: NodeKind;
  locale: AppLocale;
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  style?: Partial<FlowNodeStyle>;
  currentStyle?: FlowNodeStyle;
  parentId?: string | null;
  groupId?: string | null;
  zIndex?: number;
  extras?: Partial<
    Pick<FlowNodeModel, 'points' | 'imageSrc' | 'crop' | 'embedUrl' | 'arrowEnd' | 'hyperlink'>
  >;
}

export function mergeStyleForNewNode(
  kind: NodeKind,
  current?: FlowNodeStyle,
): FlowNodeStyle {
  const base = createDefaultNodeStyle(kind);
  if (!current) return base;
  if (kind === 'image' || kind === 'embed') {
    return { ...base, opacity: current.opacity };
  }
  if (kind === 'text') {
    return {
      ...base,
      textColor: current.textColor,
      fontFamily: current.fontFamily,
      fontSize: current.fontSize,
      textAlign: current.textAlign,
      opacity: current.opacity,
    };
  }
  if (kind === 'freedraw' || kind === 'line') {
    return {
      ...base,
      stroke: current.stroke,
      strokeWidth: current.strokeWidth,
      lineStyle: current.lineStyle,
      opacity: current.opacity,
      roughness: current.roughness,
    };
  }
  const spec = getNodeKindSpec(kind);
  return {
    ...base,
    fill: current.fill || base.fill,
    stroke: current.stroke || base.stroke,
    textColor: current.textColor || base.textColor,
    strokeWidth: current.strokeWidth,
    lineStyle:
      spec.defaults.lineStyle === 'dashed' && current.lineStyle === 'solid'
        ? 'dashed'
        : current.lineStyle,
    textAlign: spec.defaults.textAlign,
    opacity: current.opacity,
    fontFamily: current.fontFamily,
    fontSize: current.fontSize ?? spec.defaults.fontSize,
    fillStyle: current.fillStyle,
    roughness: current.roughness,
  };
}

export function createNodeModel(input: CreateNodeModelInput): FlowNodeModel {
  if (!isNodeKind(input.kind)) {
    throw new Error(`UNKNOWN_NODE_KIND:${String(input.kind)}`);
  }
  const spec = getNodeKindSpec(input.kind);
  const style = normalizeNodeStyle(
    input.style ?? mergeStyleForNewNode(input.kind, input.currentStyle),
    input.kind,
  );
  const text =
    input.text !== undefined
      ? input.text
      : spec.defaults.text
        ? localizedNodeDefaultText(input.locale, input.kind)
        : '';
  return {
    id: '',
    type: input.kind,
    x: Math.round(input.x),
    y: Math.round(input.y),
    width: input.width ?? spec.defaults.width,
    height: input.height ?? spec.defaults.height,
    text,
    style,
    parentId: input.parentId ?? null,
    groupId: input.groupId ?? null,
    zIndex: input.zIndex ?? spec.defaults.zIndexBase,
    hyperlink: input.extras?.hyperlink ?? null,
    points: input.extras?.points,
    imageSrc: input.extras?.imageSrc ?? null,
    crop: input.extras?.crop ?? null,
    embedUrl: input.extras?.embedUrl ?? null,
    arrowEnd: input.extras?.arrowEnd,
  };
}

export function createEdgeModel(
  diagramType: DiagramType,
  partial: Partial<FlowEdgeModel> &
    Pick<FlowEdgeModel, 'source' | 'target'> & {
      sourceHandle?: HandlePosition;
      targetHandle?: HandlePosition;
    },
): FlowEdgeModel {
  const defaults = getDiagramTypeSpec(diagramType).defaultEdge;
  return {
    id: partial.id ?? '',
    source: partial.source,
    sourceHandle: partial.sourceHandle ?? 'right',
    target: partial.target,
    targetHandle: partial.targetHandle ?? 'left',
    routeType: partial.routeType ?? defaults.routeType,
    lineStyle: partial.lineStyle ?? defaults.lineStyle,
    stroke: partial.stroke ?? '#4B5563',
    strokeWidth: partial.strokeWidth ?? 1.5,
    startArrow: partial.startArrow ?? defaults.startArrow,
    endArrow: partial.endArrow ?? defaults.endArrow,
    label: partial.label ?? '',
    opacity: partial.opacity ?? 1,
    roughness: partial.roughness ?? 0,
  };
}

function withId(node: FlowNodeModel, id: string): FlowNodeModel {
  return { ...node, id };
}

export function createSeedDiagram(
  diagramType: DiagramType,
  locale: AppLocale,
): { nodes: FlowNodeModel[]; edges: FlowEdgeModel[] } {
  const spec = getDiagramTypeSpec(diagramType);
  if (spec.seed === 'mindmap') {
    const topic = withId(
      createNodeModel({
        kind: 'topic',
        locale,
        x: 420,
        y: 280,
        text:
          locale === 'zh-CN'
            ? '中心主题'
            : locale === 'ja'
              ? '中心トピック'
              : locale === 'fr'
                ? 'Sujet central'
                : 'Central topic',
      }),
      'seed-topic',
    );
    return { nodes: [topic], edges: [] };
  }
  if (spec.seed === 'orgchart') {
    const root = withId(
      createNodeModel({ kind: 'orgPerson', locale, x: 400, y: 80 }),
      'seed-org',
    );
    return { nodes: [root], edges: [] };
  }
  if (spec.seed === 'swimlane') {
    const pool = withId(
      createNodeModel({ kind: 'pool', locale, x: 80, y: 80, width: 860, height: 400 }),
      'seed-pool',
    );
    const laneA = withId(
      createNodeModel({
        kind: 'lane',
        locale,
        x: 40,
        y: 40,
        width: 800,
        height: 160,
        parentId: pool.id,
      }),
      'seed-lane-a',
    );
    const laneB = withId(
      createNodeModel({
        kind: 'lane',
        locale,
        x: 40,
        y: 212,
        width: 800,
        height: 160,
        parentId: pool.id,
      }),
      'seed-lane-b',
    );
    return { nodes: [pool, laneA, laneB], edges: [] };
  }
  if (spec.seed === 'gantt') {
    const axis = withId(
      createNodeModel({ kind: 'ganttAxis', locale, x: 80, y: 80, width: 720, height: 48 }),
      'seed-gantt-axis',
    );
    const taskA = withId(
      createNodeModel({ kind: 'ganttTask', locale, x: 120, y: 156, width: 240, height: 36 }),
      'seed-gantt-a',
    );
    const taskB = withId(
      createNodeModel({ kind: 'ganttTask', locale, x: 280, y: 208, width: 200, height: 36 }),
      'seed-gantt-b',
    );
    return { nodes: [axis, taskA, taskB], edges: [] };
  }
  return { nodes: [], edges: [] };
}

export function nextZIndex(kind: NodeKind, currentMax: number): number {
  const spec = getNodeKindSpec(kind);
  if (spec.interaction.container) return spec.defaults.zIndexBase;
  return Math.max(spec.defaults.zIndexBase, currentMax + 1);
}
