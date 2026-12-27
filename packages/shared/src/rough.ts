import type { Point2D, Roughness } from './types.js';

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function jitter(rand: () => number, amount: number): number {
  return (rand() - 0.5) * amount * 2;
}

export function roughnessAmount(roughness: Roughness | undefined): number {
  if (roughness === 2) return 2.4;
  if (roughness === 1) return 1.2;
  return 0;
}

export function roughLinePath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seedKey: string,
  roughness: Roughness | undefined,
): string {
  const amount = roughnessAmount(roughness);
  if (amount === 0) return `M ${x1} ${y1} L ${x2} ${y2}`;
  const rand = mulberry32(hashSeed(seedKey));
  const mx = (x1 + x2) / 2 + jitter(rand, amount * 2);
  const my = (y1 + y2) / 2 + jitter(rand, amount * 2);
  return `M ${x1 + jitter(rand, amount)} ${y1 + jitter(rand, amount)} Q ${mx} ${my} ${x2 + jitter(rand, amount)} ${y2 + jitter(rand, amount)}`;
}

export function roughRectPath(
  x: number,
  y: number,
  w: number,
  h: number,
  seedKey: string,
  roughness: Roughness | undefined,
): string {
  const amount = roughnessAmount(roughness);
  if (amount === 0) {
    return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
  }
  const rand = mulberry32(hashSeed(seedKey));
  const p = (px: number, py: number) =>
    `${px + jitter(rand, amount)} ${py + jitter(rand, amount)}`;
  return `M ${p(x, y)} L ${p(x + w, y)} L ${p(x + w, y + h)} L ${p(x, y + h)} Z`;
}

export function roughEllipsePath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seedKey: string,
  roughness: Roughness | undefined,
): string {
  const amount = roughnessAmount(roughness);
  const rand = mulberry32(hashSeed(seedKey));
  const steps = 16;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = (Math.PI * 2 * i) / steps;
    const jx = amount ? jitter(rand, amount) : 0;
    const jy = amount ? jitter(rand, amount) : 0;
    pts.push(`${i === 0 ? 'M' : 'L'} ${cx + Math.cos(a) * rx + jx} ${cy + Math.sin(a) * ry + jy}`);
  }
  return `${pts.join(' ')} Z`;
}

export function pointsToPath(points: Point2D[], offsetX = 0, offsetY = 0): string {
  if (points.length === 0) return '';
  return points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x + offsetX} ${p.y + offsetY}`)
    .join(' ');
}

export function boundsFromPoints(points: Point2D[], pad = 8): {
  x: number;
  y: number;
  width: number;
  height: number;
  local: Point2D[];
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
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
