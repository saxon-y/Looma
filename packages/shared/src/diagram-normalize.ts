import { NODE_DEFAULTS, type FlowNodeType } from './constants.js';
import { getNodeKindSpec, isNodeKind } from './node-kinds.js';
import type {
  FillStyle,
  FlowEdgeModel,
  FlowNodeModel,
  FlowNodeStyle,
  FontFamily,
  ImageCrop,
  LineStyle,
  Point2D,
  Roughness,
} from './types.js';

const LINE_STYLES = new Set<LineStyle>(['solid', 'dashed', 'dotted']);
const FILL_STYLES = new Set<FillStyle>(['solid', 'hachure', 'crossHatch', 'none']);
const FONT_FAMILIES = new Set<FontFamily>(['sans', 'serif', 'mono', 'hand']);

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function normalizeLineStyle(value: unknown, fallback: LineStyle = 'solid'): LineStyle {
  return LINE_STYLES.has(value as LineStyle) ? (value as LineStyle) : fallback;
}

export function normalizeRoughness(value: unknown): Roughness {
  if (value === 1 || value === 2) return value;
  return 0;
}

export function normalizeOpacity(value: unknown, fallback = 1): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return clamp(n, 0, 1);
}

export function normalizeFontSize(value: unknown, fallback = 14): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return clamp(Math.round(n), 10, 64);
}

export function normalizeNodeStyle(
  style: Partial<FlowNodeStyle> | undefined,
  type: FlowNodeType,
): FlowNodeStyle {
  const kind = isNodeKind(type) ? type : 'process';
  const spec = getNodeKindSpec(kind);
  const def = NODE_DEFAULTS[kind];
  const strokeWidth = style?.strokeWidth;
  return {
    fill: style?.fill ?? def.fill,
    stroke: style?.stroke ?? def.stroke,
    textColor: style?.textColor ?? def.textColor,
    strokeWidth: strokeWidth === 1 || strokeWidth === 2 ? strokeWidth : 1.5,
    lineStyle: normalizeLineStyle(style?.lineStyle, def.lineStyle),
    textAlign:
      style?.textAlign === 'left' || style?.textAlign === 'right'
        ? style.textAlign
        : spec.defaults.textAlign,
    opacity: normalizeOpacity(style?.opacity, 1),
    fontFamily: FONT_FAMILIES.has(style?.fontFamily as FontFamily)
      ? (style?.fontFamily as FontFamily)
      : 'sans',
    fontSize: normalizeFontSize(style?.fontSize, spec.defaults.fontSize),
    fillStyle: FILL_STYLES.has(style?.fillStyle as FillStyle)
      ? (style?.fillStyle as FillStyle)
      : 'solid',
    roughness: normalizeRoughness(style?.roughness),
  };
}

export function normalizePoints(value: unknown): Point2D[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const points: Point2D[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const x = Number((item as Point2D).x);
    const y = Number((item as Point2D).y);
    if (Number.isFinite(x) && Number.isFinite(y)) points.push({ x, y });
  }
  return points.length ? points : undefined;
}

export function normalizeCrop(value: unknown): ImageCrop | null {
  if (!value || typeof value !== 'object') return null;
  const crop = value as ImageCrop;
  const x = Number(crop.x);
  const y = Number(crop.y);
  const width = Number(crop.width);
  const height = Number(crop.height);
  if (![x, y, width, height].every(Number.isFinite)) return null;
  return {
    x: clamp(x, 0, 1),
    y: clamp(y, 0, 1),
    width: clamp(width, 0.05, 1),
    height: clamp(height, 0.05, 1),
  };
}

export function sanitizeHyperlink(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.toString();
  } catch {
    return null;
  }
  return null;
}

export function normalizeFlowNode(node: FlowNodeModel): FlowNodeModel {
  const type = isNodeKind(node.type) ? node.type : 'process';
  return {
    ...node,
    type,
    style: normalizeNodeStyle(node.style, type),
    hyperlink: sanitizeHyperlink(node.hyperlink),
    points: normalizePoints(node.points),
    imageSrc: typeof node.imageSrc === 'string' ? node.imageSrc : null,
    crop: normalizeCrop(node.crop),
    embedUrl: sanitizeHyperlink(node.embedUrl),
    arrowEnd: Boolean(node.arrowEnd),
  };
}

export function normalizeFlowEdge(edge: FlowEdgeModel): FlowEdgeModel {
  return {
    ...edge,
    lineStyle: normalizeLineStyle(edge.lineStyle, 'solid'),
    opacity: normalizeOpacity(edge.opacity, 1),
    roughness: normalizeRoughness(edge.roughness),
  };
}

export function createDefaultNodeStyle(type: FlowNodeType): FlowNodeStyle {
  return normalizeNodeStyle(undefined, type);
}
