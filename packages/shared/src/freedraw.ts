import { getStroke } from 'perfect-freehand';
import type { Point2D } from './types.js';

/** Matches Excalidraw's pressure-sensitive freedraw tuning, with extra smoothing. */
const SIZE_FACTOR = 4.25;
const THINNING = 0.6;
const SMOOTHING = 0.7;
const STREAMLINE = 0.75;
const MIN_POINT_DISTANCE = 0.4;
const SMOOTH_PASSES = 4;
/** Keep intentional corners; only average gentle bends. */
const CORNER_RADIANS = Math.PI / 3.4;

function easeOutSine(t: number): number {
  return Math.sin((t * Math.PI) / 2);
}

function med(a: number[], b: number[]): [number, number] {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function turnAngle(a: Point2D, b: Point2D, c: Point2D): number {
  const v1x = b.x - a.x;
  const v1y = b.y - a.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const n1 = Math.hypot(v1x, v1y) || 1;
  const n2 = Math.hypot(v2x, v2y) || 1;
  const dot = (v1x * v2x + v1y * v2y) / (n1 * n2);
  return Math.acos(Math.max(-1, Math.min(1, dot)));
}

function dedupePoints(points: Point2D[]): Point2D[] {
  const out: Point2D[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(point.x - last.x, point.y - last.y) >= MIN_POINT_DISTANCE) {
      out.push(point);
    }
  }
  return out;
}

function smoothPoints(points: Point2D[]): Point2D[] {
  let current = points;
  for (let pass = 0; pass < SMOOTH_PASSES; pass += 1) {
    const next: Point2D[] = [current[0]];
    for (let i = 1; i < current.length - 1; i += 1) {
      const prev = current[i - 1];
      const point = current[i];
      const following = current[i + 1];
      if (turnAngle(prev, point, following) > CORNER_RADIANS) {
        next.push(point);
        continue;
      }
      next.push({
        x: prev.x * 0.25 + point.x * 0.5 + following.x * 0.25,
        y: prev.y * 0.25 + point.y * 0.5 + following.y * 0.25,
      });
    }
    next.push(current[current.length - 1]);
    current = next;
  }
  return current;
}

/** Drop jitter and round gentle bends before the stroke outline is built. */
export function prepareFreedrawPoints(points: Point2D[]): Point2D[] {
  if (points.length < 3) return points;
  const unique = dedupePoints(points);
  if (unique.length < 3) return unique;
  return smoothPoints(unique);
}

export function freedrawStrokeSize(strokeWidth: number): number {
  return Math.max(1, strokeWidth) * SIZE_FACTOR;
}

export function getFreedrawOutlinePoints(
  points: Point2D[],
  strokeWidth: number,
  last = true,
): number[][] {
  const prepared = prepareFreedrawPoints(points);
  if (prepared.length === 0) return [];
  return getStroke(
    prepared.map((p) => [p.x, p.y]),
    {
      simulatePressure: true,
      size: freedrawStrokeSize(strokeWidth),
      thinning: THINNING,
      smoothing: SMOOTHING,
      streamline: STREAMLINE,
      easing: easeOutSine,
      last,
    },
  );
}

function formatCoord(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

export function svgPathFromStroke(points: number[][]): string {
  if (points.length === 0) return '';
  const max = points.length - 1;
  return points
    .reduce<string[]>(
      (acc, point, i, arr) => {
        if (i === max) {
          const mid = med(point, arr[0]);
          acc.push(
            formatCoord(point[0]),
            formatCoord(point[1]),
            formatCoord(mid[0]),
            formatCoord(mid[1]),
            'L',
            formatCoord(arr[0][0]),
            formatCoord(arr[0][1]),
            'Z',
          );
        } else {
          const mid = med(point, arr[i + 1]);
          acc.push(
            formatCoord(point[0]),
            formatCoord(point[1]),
            formatCoord(mid[0]),
            formatCoord(mid[1]),
          );
        }
        return acc;
      },
      ['M', formatCoord(points[0][0]), formatCoord(points[0][1]), 'Q'],
    )
    .join(' ');
}

export function freedrawSvgPath(
  points: Point2D[],
  strokeWidth: number,
  offsetX = 0,
  offsetY = 0,
  last = true,
): string {
  const outline = getFreedrawOutlinePoints(points, strokeWidth, last).map(([x, y]) => [
    x + offsetX,
    y + offsetY,
  ]);
  return svgPathFromStroke(outline);
}

export function boundsFromFreedraw(
  points: Point2D[],
  strokeWidth: number,
  pad = 2,
): {
  x: number;
  y: number;
  width: number;
  height: number;
  local: Point2D[];
} {
  const outline = getFreedrawOutlinePoints(points, strokeWidth, true);
  const source =
    outline.length > 0
      ? outline.map(([x, y]) => ({ x, y }))
      : points;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of source) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const x = minX - pad;
  const y = minY - pad;
  return {
    x,
    y,
    width: Math.max(16, maxX - minX + pad * 2),
    height: Math.max(16, maxY - minY + pad * 2),
    local: points.map((p) => ({ x: p.x - x, y: p.y - y })),
  };
}
