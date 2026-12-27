import {
  FONT_STACKS,
  lineDasharray,
  type FillStyle,
  type FlowNodeStyle,
} from '@looma/shared';

export function cssFill(style: FlowNodeStyle): string {
  const fillStyle: FillStyle = style.fillStyle ?? 'solid';
  if (fillStyle === 'none') return 'transparent';
  if (fillStyle === 'hachure') {
    return `repeating-linear-gradient(-45deg, ${style.fill}, ${style.fill} 6px, ${style.stroke}22 6px, ${style.stroke}22 7px)`;
  }
  if (fillStyle === 'crossHatch') {
    return `repeating-linear-gradient(-45deg, ${style.fill}, ${style.fill} 6px, ${style.stroke}22 6px, ${style.stroke}22 7px), repeating-linear-gradient(45deg, transparent, transparent 6px, ${style.stroke}22 6px, ${style.stroke}22 7px)`;
  }
  return style.fill;
}

export function nodeFontFamily(style: FlowNodeStyle): string {
  return FONT_STACKS[style.fontFamily ?? 'sans'];
}

export function nodeDash(style: FlowNodeStyle): string | undefined {
  return lineDasharray(style.lineStyle);
}

export async function compressImageFile(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = raw;
  });
  const maxSide = 1280;
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dataUrl: raw, width: img.width, height: img.height };
  ctx.drawImage(img, 0, 0, width, height);
  const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  return {
    dataUrl: canvas.toDataURL(mime, mime === 'image/jpeg' ? 0.84 : undefined),
    width,
    height,
  };
}

export function pointInPolygon(
  x: number,
  y: number,
  polygon: Array<{ x: number; y: number }>,
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 0.00001) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
