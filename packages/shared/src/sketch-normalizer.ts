import { z } from 'zod';
import {
  NODE_DEFAULTS,
  NODE_PALETTE,
  type FlowNodeType,
} from './constants.js';
import {
  DEFAULT_LOCALE,
  localizedNodeDefaultText,
  sketchStatsSummary,
  systemString,
  type AppLocale,
} from './locale.js';
import type {
  ArrowType,
  EdgeRouteType,
  FlowEdgeModel,
  FlowNodeModel,
  HandlePosition,
  LineStyle,
} from './types.js';
import { adaptRawAiDiagram, finalizeAiDiagram, isAiContainerKind } from './ai-diagram.js';
import { diagramTypeOrDefault, type DiagramType } from './diagram-types.js';

export type SketchColorKey =
  | 'white'
  | 'gray'
  | 'blue'
  | 'green'
  | 'yellow'
  | 'pink';

export const rawVlmNodeSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.string().trim().min(1).max(32).catch('process'),
  text: z.string().max(400).catch(''),
  x: z.number().finite().min(-100).max(1100),
  y: z.number().finite().min(-100).max(1100),
  width: z.number().finite().positive().max(1100).optional(),
  height: z.number().finite().positive().max(1100).optional(),
  color: z
    .enum(['white', 'gray', 'blue', 'green', 'yellow', 'pink'])
    .optional()
    .catch(undefined),
  parentFrameId: z.string().trim().max(64).nullable().optional(),
});

export const rawVlmEdgeSchema = z.object({
  source: z.string().trim().min(1).max(64),
  target: z.string().trim().min(1).max(64),
  label: z.string().max(120).optional().default(''),
  lineStyle: z.enum(['solid', 'dashed']).optional().catch('solid'),
  routeType: z
    .enum(['smoothstep', 'straight', 'bezier'])
    .optional()
    .catch('smoothstep'),
  startArrow: z
    .enum(['none', 'arrowClosed', 'arrowOpen'])
    .optional()
    .catch('none'),
  endArrow: z
    .enum(['none', 'arrowClosed', 'arrowOpen'])
    .optional()
    .catch('arrowClosed'),
});

export const rawVlmFlowchartSchema = z.object({
  title: z.string().trim().max(120).optional().default(''),
  summary: z.string().trim().max(300).optional().default(''),
  nodes: z.array(rawVlmNodeSchema).max(200),
  edges: z.array(rawVlmEdgeSchema).max(400).default([]),
});

export const rawGeneratedNodeSchema = rawVlmNodeSchema.extend({
  x: z.number().finite().min(-400).max(4000).optional(),
  y: z.number().finite().min(-400).max(4000).optional(),
});

export const rawGeneratedFlowchartSchema = z.object({
  title: z.string().trim().max(120).optional().default(''),
  summary: z.string().trim().max(300).optional().default(''),
  nodes: z.array(rawGeneratedNodeSchema).max(200),
  edges: z.array(rawVlmEdgeSchema).max(400).default([]),
});

export type RawVlmNode = z.infer<typeof rawVlmNodeSchema>;
export type RawVlmEdge = z.infer<typeof rawVlmEdgeSchema>;
export type RawVlmFlowchart = z.infer<typeof rawVlmFlowchartSchema>;
export type RawGeneratedFlowchart = z.infer<typeof rawGeneratedFlowchartSchema>;

export interface NormalizedSketchResult {
  title: string;
  summary: string;
  diagramType?: DiagramType;
  nodes: FlowNodeModel[];
  edges: FlowEdgeModel[];
  stats: {
    nodeCount: number;
    edgeCount: number;
    frameCount: number;
  };
}

const GRID_STEP = 20;

function snap(value: number): number {
  return Math.round(value / GRID_STEP) * GRID_STEP;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function visualLineUnits(line: string): number {
  let units = 0;
  for (const ch of line) {
    // CJK / full-width characters take ~1 unit; Latin/digits take ~0.58
    units += ch.charCodeAt(0) > 0x2e7f ? 1 : 0.58;
  }
  return units;
}

export function computeMinimumDimensions(
  type: FlowNodeType,
  text: string,
): { width: number; height: number } {
  const def = NODE_DEFAULTS[type] ?? NODE_DEFAULTS.process;
  if (isAiContainerKind(type)) {
    const def = NODE_DEFAULTS[type] ?? NODE_DEFAULTS.frame;
    return { width: Math.max(def.width, 320), height: Math.max(def.height, 160) };
  }

  const lines = (text || def.defaultText)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const longestUnits = lines.reduce(
    (max, l) => Math.max(max, visualLineUnits(l)),
    0,
  );
  const lineCount = Math.max(1, lines.length);

  if (type === 'decision') {
    // Diamonds lose horizontal space near top/bottom vertices, so give generous width & height
    const wrappedLines = Math.max(lineCount, Math.ceil(longestUnits / 10));
    const width = Math.max(
      def.width,
      Math.min(280, snap(Math.max(longestUnits * 15 + 68, 156))),
    );
    const height = Math.max(
      def.height,
      Math.min(180, snap(wrappedLines * 24 + 56)),
    );
    return { width, height };
  }

  if (type === 'text') {
    const width = Math.max(
      100,
      Math.min(340, snap(longestUnits * 14 + 28)),
    );
    const height = Math.max(36, snap(lineCount * 22 + 16));
    return { width, height };
  }

  const maxCharsPerLine = type === 'startEnd' ? 14 : 16;
  const effectiveLineUnits = Math.min(longestUnits, maxCharsPerLine);
  const wrappedLines = Math.max(
    lineCount,
    lines.reduce(
      (sum, l) => sum + Math.max(1, Math.ceil(visualLineUnits(l) / maxCharsPerLine)),
      0,
    ),
  );

  const extraX = type === 'io' ? 56 : type === 'subprocess' ? 52 : 40;
  const width = Math.max(
    def.width,
    Math.min(300, snap(effectiveLineUnits * 14 + extraX)),
  );
  const height = Math.max(
    def.height,
    Math.min(200, snap(wrappedLines * 22 + 28)),
  );
  return { width, height };
}

function resolveNodeStyle(
  type: FlowNodeType,
  colorKey?: SketchColorKey,
): FlowNodeModel['style'] {
  const def = NODE_DEFAULTS[type] ?? NODE_DEFAULTS.process;
  const preset = colorKey
    ? NODE_PALETTE.find((p) => p.id === colorKey)
    : undefined;

  if (isAiContainerKind(type)) {
    return {
      fill:
        preset && preset.id !== 'white'
          ? `${preset.fill}AA`
          : def.fill,
      stroke: preset && preset.id !== 'white' ? preset.stroke : def.stroke,
      textColor:
        preset && preset.id !== 'white' ? preset.textColor : def.textColor,
      strokeWidth: 1.5,
      lineStyle: def.lineStyle,
      textAlign: 'left',
    };
  }

  if (type === 'text') {
    return {
      fill: 'transparent',
      stroke: 'transparent',
      textColor: preset ? preset.textColor : def.textColor,
      strokeWidth: 1,
      lineStyle: 'solid',
      textAlign: 'center',
    };
  }

  if (preset) {
    return {
      fill: preset.fill,
      stroke: preset.stroke,
      textColor: preset.textColor,
      strokeWidth: 1.5,
      lineStyle: def.lineStyle,
      textAlign: 'center',
    };
  }

  return {
    fill: def.fill,
    stroke: def.stroke,
    textColor: def.textColor,
    strokeWidth: 1.5,
    lineStyle: def.lineStyle,
    textAlign: 'center',
  };
}

interface WorkingNode {
  rawId: string;
  id: string;
  type: FlowNodeType;
  text: string;
  // Absolute canvas coordinates prior to parent-relative conversion
  x: number;
  y: number;
  width: number;
  height: number;
  rawX: number;
  rawY: number;
  rawW: number;
  rawH: number;
  color?: SketchColorKey;
  parentRawId: string | null;
}

function chooseHandles(
  src: { x: number; y: number; width: number; height: number },
  tgt: { x: number; y: number; width: number; height: number },
): { sourceHandle: HandlePosition; targetHandle: HandlePosition } {
  const scx = src.x + src.width / 2;
  const scy = src.y + src.height / 2;
  const tcx = tgt.x + tgt.width / 2;
  const tcy = tgt.y + tgt.height / 2;

  const dx = tcx - scx;
  const dy = tcy - scy;

  // Weight vertical flow slightly higher when distances are near-equal (standard top-down flowcharts)
  if (Math.abs(dy) >= Math.abs(dx) * 0.72) {
    if (dy >= 0) {
      return { sourceHandle: 'bottom', targetHandle: 'top' };
    }
    return { sourceHandle: 'top', targetHandle: 'bottom' };
  }

  if (dx >= 0) {
    return { sourceHandle: 'right', targetHandle: 'left' };
  }
  return { sourceHandle: 'left', targetHandle: 'right' };
}

function verticalDistance(
  src: { y: number; height: number },
  tgt: { y: number; height: number },
): number {
  return Math.abs(tgt.y + tgt.height / 2 - (src.y + src.height / 2));
}

/**
 * When several outgoing edges would share the same vertical corridor,
 * keep the nearest successor on the main axis and route the rest sideways
 * so branch labels stay readable.
 */
function spreadBranchHandles(
  edges: Array<{
    src: WorkingNode;
    tgt: WorkingNode;
    sourceHandle: HandlePosition;
    targetHandle: HandlePosition;
  }>,
): void {
  const bySource = new Map<string, typeof edges>();
  for (const edge of edges) {
    const list = bySource.get(edge.src.id) ?? [];
    list.push(edge);
    bySource.set(edge.src.id, list);
  }

  for (const group of bySource.values()) {
    if (group.length < 2) continue;
    const downward = group.filter((edge) => edge.sourceHandle === 'bottom');
    const upward = group.filter((edge) => edge.sourceHandle === 'top');
    for (const aligned of [downward, upward]) {
      if (aligned.length < 2) continue;
      aligned.sort(
        (a, b) =>
          verticalDistance(a.src, a.tgt) - verticalDistance(b.src, b.tgt) ||
          a.tgt.x - b.tgt.x,
      );
      aligned.slice(1).forEach((edge, index) => {
        const side: HandlePosition = index % 2 === 0 ? 'right' : 'left';
        edge.sourceHandle = side;
        edge.targetHandle = side;
      });
    }
  }
}

/**
 * Deterministically converts VLM normalized [0..1000] sketch output into clean,
 * non-overlapping, Looma-styled FlowNodeModel[] and FlowEdgeModel[].
 */
export function normalizeVlmFlowchart(
  rawInput: RawVlmFlowchart,
  locale: AppLocale = DEFAULT_LOCALE,
  diagramType: DiagramType = 'flowchart',
): NormalizedSketchResult {
  const resolvedType = diagramTypeOrDefault(diagramType);
  const parsed = adaptRawAiDiagram(rawVlmFlowchartSchema.parse(rawInput), resolvedType);

  // Deduplicate raw node IDs defensively
  const seenRawIds = new Set<string>();
  const uniqueRawNodes: RawVlmNode[] = [];
  for (const n of parsed.nodes) {
    if (seenRawIds.has(n.id)) continue;
    seenRawIds.add(n.id);
    uniqueRawNodes.push(n);
  }

  if (uniqueRawNodes.length === 0) {
    return {
      title: parsed.title || systemString(locale, 'aiDocTitle'),
      summary: parsed.summary || systemString(locale, 'sketchEmpty'),
      nodes: [],
      edges: [],
      diagramType: resolvedType,
      stats: { nodeCount: 0, edgeCount: 0, frameCount: 0 },
    };
  }

  const nonFrameCount = uniqueRawNodes.filter((n) => !isAiContainerKind(n.type)).length;
  // Scale normalized 0..1000 space proportionally to diagram density so nodes have breathing room
  const baseCanvasW = clamp(760 + nonFrameCount * 55, 920, 1800);
  const baseCanvasH = clamp(620 + nonFrameCount * 48, 760, 1600);

  // Compute bounding range of raw coordinates to avoid wasted margins
  let minRawX = Infinity;
  let minRawY = Infinity;
  let maxRawX = -Infinity;
  let maxRawY = -Infinity;
  for (const n of uniqueRawNodes) {
    const rw = n.width ?? (isAiContainerKind(n.type) ? 350 : 140);
    const rh = n.height ?? (isAiContainerKind(n.type) ? 240 : 75);
    minRawX = Math.min(minRawX, n.x);
    minRawY = Math.min(minRawY, n.y);
    maxRawX = Math.max(maxRawX, n.x + rw);
    maxRawY = Math.max(maxRawY, n.y + rh);
  }
  const spanRawX = Math.max(250, maxRawX - minRawX);
  const spanRawY = Math.max(250, maxRawY - minRawY);

  const scaleX = baseCanvasW / spanRawX;
  const scaleY = baseCanvasH / spanRawY;

  const working: WorkingNode[] = uniqueRawNodes.map((n, index) => {
    const kind = n.type as FlowNodeType;
    const def = NODE_DEFAULTS[kind] ?? NODE_DEFAULTS.process;
    const rw = n.width ?? (isAiContainerKind(n.type) ? 350 : 140);
    const rh = n.height ?? (isAiContainerKind(n.type) ? 240 : 75);
    const cleanText = n.text.trim() || localizedNodeDefaultText(locale, kind);
    const minDims = computeMinimumDimensions(kind, cleanText);

    const scaledW =
      isAiContainerKind(n.type)
        ? Math.max(minDims.width, snap(rw * scaleX))
        : Math.max(minDims.width, Math.min(320, snap(rw * scaleX * 0.9)));
    const scaledH =
      isAiContainerKind(n.type)
        ? Math.max(minDims.height, snap(rh * scaleY))
        : Math.max(minDims.height, Math.min(200, snap(rh * scaleY * 0.9)));

    // Map center of raw node to center of scaled node
    const rawCx = n.x + rw / 2;
    const rawCy = n.y + rh / 2;
    const canvasCx = 80 + (rawCx - minRawX) * scaleX;
    const canvasCy = 80 + (rawCy - minRawY) * scaleY;

    return {
      rawId: n.id,
      id: `ai_n_${index + 1}`,
      type: kind,
      text: cleanText,
      x: snap(canvasCx - scaledW / 2),
      y: snap(canvasCy - scaledH / 2),
      width: scaledW,
      height: scaledH,
      rawX: n.x,
      rawY: n.y,
      rawW: rw,
      rawH: rh,
      color: n.color,
      parentRawId: n.parentFrameId ?? null,
    };
  });

  const frameNodes = working.filter((n) => isAiContainerKind(n.type));
  const frameRawIds = new Set(frameNodes.map((f) => f.rawId));
  const regularNodes = working.filter((n) => !isAiContainerKind(n.type));

  // Validate explicit parentFrameId or infer containment from raw normalized coordinates
  for (const node of regularNodes) {
    if (node.parentRawId && !frameRawIds.has(node.parentRawId)) {
      node.parentRawId = null;
    }
    if (!node.parentRawId && frameNodes.length > 0) {
      const rcx = node.rawX + node.rawW / 2;
      const rcy = node.rawY + node.rawH / 2;
      // Pick smallest enclosing frame if center lies inside
      let bestFrame: WorkingNode | null = null;
      let bestArea = Infinity;
      for (const f of frameNodes) {
        if (
          rcx >= f.rawX &&
          rcx <= f.rawX + f.rawW &&
          rcy >= f.rawY &&
          rcy <= f.rawY + f.rawH
        ) {
          const area = f.rawW * f.rawH;
          if (area < bestArea) {
            bestArea = area;
            bestFrame = f;
          }
        }
      }
      if (bestFrame) {
        node.parentRawId = bestFrame.rawId;
      }
    }
  }

  for (const node of frameNodes) {
    if (node.parentRawId && !frameRawIds.has(node.parentRawId)) {
      node.parentRawId = null;
    }
    if (!node.parentRawId && frameNodes.length > 1) {
      const rcx = node.rawX + node.rawW / 2;
      const rcy = node.rawY + node.rawH / 2;
      let bestFrame: WorkingNode | null = null;
      let bestArea = Infinity;
      for (const f of frameNodes) {
        if (f.rawId === node.rawId) continue;
        if (
          rcx >= f.rawX &&
          rcx <= f.rawX + f.rawW &&
          rcy >= f.rawY &&
          rcy <= f.rawY + f.rawH
        ) {
          const area = f.rawW * f.rawH;
          if (area < bestArea && area > node.rawW * node.rawH) {
            bestArea = area;
            bestFrame = f;
          }
        }
      }
      if (bestFrame) node.parentRawId = bestFrame.rawId;
    }
  }

  // Iterative de-collision pass among regular (non-frame) nodes
  const MIN_GAP = 32;
  for (let iter = 0; iter < 18; iter += 1) {
    let movedAny = false;
    for (let i = 0; i < regularNodes.length; i += 1) {
      for (let j = i + 1; j < regularNodes.length; j += 1) {
        const a = regularNodes[i];
        const b = regularNodes[j];

        const acx = a.x + a.width / 2;
        const acy = a.y + a.height / 2;
        const bcx = b.x + b.width / 2;
        const bcy = b.y + b.height / 2;

        const overlapX = (a.width + b.width) / 2 + MIN_GAP - Math.abs(bcx - acx);
        const overlapY =
          (a.height + b.height) / 2 + MIN_GAP - Math.abs(bcy - acy);

        if (overlapX > 0 && overlapY > 0) {
          movedAny = true;
          // Push apart along the axis requiring less displacement
          if (overlapX < overlapY) {
            const shift = Math.ceil(overlapX / 2);
            if (bcx >= acx) {
              a.x -= shift;
              b.x += shift;
            } else {
              a.x += shift;
              b.x -= shift;
            }
          } else {
            const shift = Math.ceil(overlapY / 2);
            if (bcy >= acy) {
              a.y -= shift;
              b.y += shift;
            } else {
              a.y += shift;
              b.y -= shift;
            }
          }
        }
      }
    }
    if (!movedAny) break;
  }

  // Snap regular nodes after de-collision
  for (const n of regularNodes) {
    n.x = snap(n.x);
    n.y = snap(n.y);
  }

  // Fit frames cleanly around their child nodes with generous padding
  const FRAME_PAD_TOP = 44;
  const FRAME_PAD_X = 28;
  const FRAME_PAD_BOTTOM = 28;
  const framesByArea = [...frameNodes].sort(
    (a, b) => a.rawW * a.rawH - b.rawW * b.rawH,
  );
  for (const frame of framesByArea) {
    const children = working.filter((n) => n.parentRawId === frame.rawId);
    if (children.length > 0) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const c of children) {
        minX = Math.min(minX, c.x);
        minY = Math.min(minY, c.y);
        maxX = Math.max(maxX, c.x + c.width);
        maxY = Math.max(maxY, c.y + c.height);
      }
      frame.x = snap(minX - FRAME_PAD_X);
      frame.y = snap(minY - FRAME_PAD_TOP);
      frame.width = Math.max(240, snap(maxX - frame.x + FRAME_PAD_X));
      frame.height = Math.max(160, snap(maxY - frame.y + FRAME_PAD_BOTTOM));
    }
  }

  // Shift entire graph so top-left starts cleanly at (80, 80)
  let globalMinX = Infinity;
  let globalMinY = Infinity;
  for (const n of working) {
    globalMinX = Math.min(globalMinX, n.x);
    globalMinY = Math.min(globalMinY, n.y);
  }
  const shiftX = snap(80 - globalMinX);
  const shiftY = snap(80 - globalMinY);
  for (const n of working) {
    n.x += shiftX;
    n.y += shiftY;
  }

  const byRawId = new Map<string, WorkingNode>();
  for (const n of working) byRawId.set(n.rawId, n);

  // Build final FlowNodeModel[] (frames first so parentId exists before children)
  const finalNodes: FlowNodeModel[] = [];

  const orderedFrames = [...frameNodes].sort((a, b) => {
    if (a.parentRawId === b.rawId) return 1;
    if (b.parentRawId === a.rawId) return -1;
    return 0;
  });
  for (const f of orderedFrames) {
    const parentFrame = f.parentRawId ? byRawId.get(f.parentRawId) : null;
    finalNodes.push({
      id: f.id,
      type: f.type,
      x: parentFrame ? Math.round(f.x - parentFrame.x) : f.x,
      y: parentFrame ? Math.round(f.y - parentFrame.y) : f.y,
      width: f.width,
      height: f.height,
      text: f.text,
      style: resolveNodeStyle(f.type, f.color),
      parentId: parentFrame ? parentFrame.id : null,
      groupId: null,
      zIndex: 0,
    });
  }

  regularNodes.forEach((n, idx) => {
    const parentFrame = n.parentRawId ? byRawId.get(n.parentRawId) : null;
    finalNodes.push({
      id: n.id,
      type: n.type,
      // React Flow v12 uses parent-relative coordinates when parentId is set
      x: parentFrame ? Math.round(n.x - parentFrame.x) : n.x,
      y: parentFrame ? Math.round(n.y - parentFrame.y) : n.y,
      width: n.width,
      height: n.height,
      text: n.text,
      style: resolveNodeStyle(n.type, n.color),
      parentId: parentFrame ? parentFrame.id : null,
      groupId: null,
      zIndex: 10 + idx,
    });
  });

  // Build sanitized FlowEdgeModel[] using true absolute positions for anchor calculation
  const seenEdgeKeys = new Set<string>();
  const pendingEdges: Array<{
    src: WorkingNode;
    tgt: WorkingNode;
    sourceHandle: HandlePosition;
    targetHandle: HandlePosition;
    routeType: EdgeRouteType;
    lineStyle: LineStyle;
    startArrow: ArrowType;
    endArrow: ArrowType;
    label: string;
  }> = [];

  parsed.edges.forEach((e) => {
    const src = byRawId.get(e.source);
    const tgt = byRawId.get(e.target);
    if (!src || !tgt || src.id === tgt.id) return;

    const cleanLabel = (e.label || '').trim();
    const dedupKey = `${src.id}->${tgt.id}:${cleanLabel}`;
    if (seenEdgeKeys.has(dedupKey)) return;
    seenEdgeKeys.add(dedupKey);

    const { sourceHandle, targetHandle } = chooseHandles(src, tgt);
    pendingEdges.push({
      src,
      tgt,
      sourceHandle,
      targetHandle,
      routeType: (e.routeType ?? 'smoothstep') as EdgeRouteType,
      lineStyle: (e.lineStyle ?? 'solid') as LineStyle,
      startArrow: (e.startArrow ?? 'none') as ArrowType,
      endArrow: (e.endArrow ?? 'arrowClosed') as ArrowType,
      label: cleanLabel,
    });
  });

  spreadBranchHandles(pendingEdges);

  const finalEdges: FlowEdgeModel[] = pendingEdges.map((edge, index) => ({
    id: `ai_e_${index + 1}`,
    source: edge.src.id,
    sourceHandle: edge.sourceHandle,
    target: edge.tgt.id,
    targetHandle: edge.targetHandle,
    routeType: edge.routeType,
    lineStyle: edge.lineStyle,
    stroke: '#4B5563',
    strokeWidth: 1.5,
    startArrow: edge.startArrow,
    endArrow: edge.endArrow,
    label: edge.label,
  }));

  const stats = {
    nodeCount: regularNodes.length,
    edgeCount: finalEdges.length,
    frameCount: frameNodes.length,
  };

  const defaultSummary = sketchStatsSummary(locale, stats);

  return finalizeAiDiagram(
    {
      title: parsed.title?.trim() || systemString(locale, 'aiDocTitle'),
      summary: parsed.summary?.trim() || defaultSummary,
      diagramType: resolvedType,
      nodes: finalNodes,
      edges: finalEdges,
      stats,
    },
    resolvedType,
    locale,
  );
}
