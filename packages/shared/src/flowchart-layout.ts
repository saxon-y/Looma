import { NODE_DEFAULTS } from './constants.js';
import {
  computeMinimumDimensions,
  normalizeVlmFlowchart,
  rawGeneratedFlowchartSchema,
  type NormalizedSketchResult,
  type RawGeneratedFlowchart,
  type RawVlmEdge,
  type RawVlmFlowchart,
  type RawVlmNode,
} from './sketch-normalizer.js';
import { DEFAULT_LOCALE, type AppLocale } from './locale.js';
import { adaptRawAiDiagram, isAiContainerKind } from './ai-diagram.js';
import { diagramTypeOrDefault, type DiagramType } from './diagram-types.js';
import type { FlowNodeType } from './constants.js';

export type FlowchartLayoutDirection = 'TB' | 'LR';

interface LayoutNode {
  id: string;
  type: RawVlmNode['type'];
  text: string;
  width: number;
  height: number;
  color?: RawVlmNode['color'];
  parentFrameId: string | null;
  rank: number;
  order: number;
  x: number;
  y: number;
}

const RANK_GAP = 88;
const NODE_GAP = 48;
const FRAME_PAD_X = 36;
const FRAME_PAD_TOP = 52;
const FRAME_PAD_BOTTOM = 32;
const ORIGIN = 80;

function nodeSize(type: string, text: string): { width: number; height: number } {
  const kind = type as FlowNodeType;
  const min = computeMinimumDimensions(kind, text);
  const def = NODE_DEFAULTS[kind] ?? NODE_DEFAULTS.process;
  return {
    width: Math.max(min.width, def.width),
    height: Math.max(min.height, def.height),
  };
}

function assignRanks(
  nodeIds: string[],
  edges: Array<{ source: string; target: string }>,
): Map<string, number> {
  const idSet = new Set(nodeIds);
  const outgoing = new Map<string, string[]>();
  const indegree = new Map<string, number>();
  for (const id of nodeIds) {
    outgoing.set(id, []);
    indegree.set(id, 0);
  }
  for (const edge of edges) {
    if (!idSet.has(edge.source) || !idSet.has(edge.target) || edge.source === edge.target) {
      continue;
    }
    outgoing.get(edge.source)!.push(edge.target);
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
  }

  const ranks = new Map<string, number>();
  const queue = nodeIds.filter((id) => (indegree.get(id) ?? 0) === 0);
  for (const id of queue) ranks.set(id, 0);

  const remaining = new Map(indegree);
  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentRank = ranks.get(current) ?? 0;
    for (const next of outgoing.get(current) ?? []) {
      ranks.set(next, Math.max(ranks.get(next) ?? 0, currentRank + 1));
      remaining.set(next, (remaining.get(next) ?? 1) - 1);
      if ((remaining.get(next) ?? 0) <= 0) queue.push(next);
    }
  }

  let fallbackRank = 0;
  for (const rank of ranks.values()) fallbackRank = Math.max(fallbackRank, rank);
  for (const id of nodeIds) {
    if (!ranks.has(id)) {
      fallbackRank += 1;
      ranks.set(id, fallbackRank);
    }
  }
  return ranks;
}

function layoutGroup(
  nodes: LayoutNode[],
  edges: Array<{ source: string; target: string }>,
  direction: FlowchartLayoutDirection,
): { width: number; height: number } {
  if (nodes.length === 0) return { width: 0, height: 0 };

  const ranks = assignRanks(
    nodes.map((n) => n.id),
    edges,
  );
  const byRank = new Map<number, LayoutNode[]>();
  for (const node of nodes) {
    node.rank = ranks.get(node.id) ?? 0;
    const list = byRank.get(node.rank) ?? [];
    list.push(node);
    byRank.set(node.rank, list);
  }

  const rankIds = [...byRank.keys()].sort((a, b) => a - b);
  for (const rank of rankIds) {
    const list = byRank.get(rank)!;
    list.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  }

  if (direction === 'LR') {
    let x = 0;
    let maxHeight = 0;
    for (const rank of rankIds) {
      const list = byRank.get(rank)!;
      const colWidth = Math.max(...list.map((n) => n.width));
      const colHeight =
        list.reduce((sum, n) => sum + n.height, 0) + NODE_GAP * Math.max(0, list.length - 1);
      maxHeight = Math.max(maxHeight, colHeight);
      let y = 0;
      for (const node of list) {
        node.x = x + (colWidth - node.width) / 2;
        node.y = y;
        y += node.height + NODE_GAP;
      }
      x += colWidth + RANK_GAP;
    }
    const totalHeight = maxHeight;
    for (const rank of rankIds) {
      const list = byRank.get(rank)!;
      const colHeight =
        list.reduce((sum, n) => sum + n.height, 0) + NODE_GAP * Math.max(0, list.length - 1);
      const shift = (totalHeight - colHeight) / 2;
      for (const node of list) node.y += shift;
    }
    return {
      width: Math.max(0, x - RANK_GAP),
      height: totalHeight,
    };
  }

  let y = 0;
  let maxWidth = 0;
  for (const rank of rankIds) {
    const list = byRank.get(rank)!;
    const rowHeight = Math.max(...list.map((n) => n.height));
    const rowWidth =
      list.reduce((sum, n) => sum + n.width, 0) + NODE_GAP * Math.max(0, list.length - 1);
    maxWidth = Math.max(maxWidth, rowWidth);
    let x = 0;
    for (const node of list) {
      node.x = x;
      node.y = y + (rowHeight - node.height) / 2;
      x += node.width + NODE_GAP;
    }
    y += rowHeight + RANK_GAP;
  }
  const totalWidth = maxWidth;
  for (const rank of rankIds) {
    const list = byRank.get(rank)!;
    const rowWidth =
      list.reduce((sum, n) => sum + n.width, 0) + NODE_GAP * Math.max(0, list.length - 1);
    const shift = (totalWidth - rowWidth) / 2;
    for (const node of list) node.x += shift;
  }
  return {
    width: totalWidth,
    height: Math.max(0, y - RANK_GAP),
  };
}

function toRawNode(node: LayoutNode): RawVlmNode {
  return {
    id: node.id,
    type: node.type,
    text: node.text,
    x: Math.round(node.x),
    y: Math.round(node.y),
    width: Math.round(node.width),
    height: Math.round(node.height),
    color: node.color,
    parentFrameId: node.parentFrameId,
  };
}

/**
 * Assign deterministic canvas coordinates for generated flowcharts that have
 * topology but no reliable source layout.
 */
export function layoutGeneratedFlowchart(
  raw: {
    title?: string;
    summary?: string;
    nodes: Array<Omit<RawVlmNode, 'x' | 'y'> & { x?: number; y?: number }>;
    edges?: RawVlmEdge[];
  },
  direction: FlowchartLayoutDirection = 'TB',
): RawVlmFlowchart {
  const seen = new Set<string>();
  const uniqueNodes = raw.nodes.filter((node) => {
    if (seen.has(node.id)) return false;
    seen.add(node.id);
    return true;
  });

  const frames = uniqueNodes.filter((n) => isAiContainerKind(n.type));
  const frameIds = new Set(frames.map((f) => f.id));
  const regular = uniqueNodes.filter((n) => !isAiContainerKind(n.type));
  const edges = (raw.edges ?? []).filter(
    (edge) => seen.has(edge.source) && seen.has(edge.target),
  );

  const layoutNodes: LayoutNode[] = regular.map((node, index) => {
    const size = nodeSize(node.type, node.text);
    const parent =
      node.parentFrameId && frameIds.has(node.parentFrameId) ? node.parentFrameId : null;
    return {
      id: node.id,
      type: node.type,
      text: node.text,
      width: size.width,
      height: size.height,
      color: node.color,
      parentFrameId: parent,
      rank: 0,
      order: index,
      x: 0,
      y: 0,
    };
  });

  const childrenByFrame = new Map<string, LayoutNode[]>();
  const ungrouped: LayoutNode[] = [];
  for (const node of layoutNodes) {
    if (node.parentFrameId) {
      const list = childrenByFrame.get(node.parentFrameId) ?? [];
      list.push(node);
      childrenByFrame.set(node.parentFrameId, list);
    } else {
      ungrouped.push(node);
    }
  }

  const frameLayouts: LayoutNode[] = [];
  for (const [index, frame] of frames.entries()) {
    const children = childrenByFrame.get(frame.id) ?? [];
    const innerEdges = edges.filter(
      (edge) =>
        children.some((c) => c.id === edge.source) &&
        children.some((c) => c.id === edge.target),
    );
    const inner = layoutGroup(children, innerEdges, direction);
    const size = nodeSize(frame.type, frame.text);
    const width = Math.max(size.width, inner.width + FRAME_PAD_X * 2);
    const height = Math.max(size.height, inner.height + FRAME_PAD_TOP + FRAME_PAD_BOTTOM);
    for (const child of children) {
      child.x += FRAME_PAD_X;
      child.y += FRAME_PAD_TOP;
    }
    frameLayouts.push({
      id: frame.id,
      type: frame.type,
      text: frame.text,
      width,
      height,
      color: frame.color,
      parentFrameId: null,
      rank: 0,
      order: index,
      x: 0,
      y: 0,
    });
  }

  const outerNodes = [...ungrouped, ...frameLayouts];
  const outerIds = new Set(outerNodes.map((n) => n.id));
  const childToOuter = new Map<string, string>();
  for (const node of layoutNodes) {
    childToOuter.set(node.id, node.parentFrameId ?? node.id);
  }
  const outerEdges = edges
    .map((edge) => ({
      source: childToOuter.get(edge.source) ?? edge.source,
      target: childToOuter.get(edge.target) ?? edge.target,
    }))
    .filter(
      (edge) =>
        outerIds.has(edge.source) &&
        outerIds.has(edge.target) &&
        edge.source !== edge.target,
    );

  layoutGroup(outerNodes, outerEdges, direction);

  const frameById = new Map(frameLayouts.map((f) => [f.id, f]));
  for (const node of layoutNodes) {
    if (!node.parentFrameId) continue;
    const frame = frameById.get(node.parentFrameId);
    if (!frame) continue;
    node.x += frame.x;
    node.y += frame.y;
  }

  let minX = Infinity;
  let minY = Infinity;
  for (const node of [...layoutNodes, ...frameLayouts]) {
    minX = Math.min(minX, node.x);
    minY = Math.min(minY, node.y);
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
  }
  const shiftX = ORIGIN - minX;
  const shiftY = ORIGIN - minY;
  for (const node of [...layoutNodes, ...frameLayouts]) {
    node.x += shiftX;
    node.y += shiftY;
  }

  return {
    title: raw.title ?? '',
    summary: raw.summary ?? '',
    nodes: [...frameLayouts, ...layoutNodes].map(toRawNode),
    edges,
  };
}

export function normalizeGeneratedFlowchart(
  rawInput: RawGeneratedFlowchart,
  locale: AppLocale = DEFAULT_LOCALE,
  direction: FlowchartLayoutDirection = 'TB',
  diagramType: DiagramType = 'flowchart',
): NormalizedSketchResult {
  const resolvedType = diagramTypeOrDefault(diagramType);
  const parsed = adaptRawAiDiagram(rawGeneratedFlowchartSchema.parse(rawInput), resolvedType);
  const laidOut = layoutGeneratedFlowchart(parsed, direction);
  return normalizeVlmFlowchart(laidOut, locale, resolvedType);
}
