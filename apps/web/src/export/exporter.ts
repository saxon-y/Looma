import {
  diagramJsonSchema,
  serializeDiagramToSvg,
  type DiagramJsonPayload,
  type ExportOptions,
  type FlowEdgeModel,
  type FlowNodeModel,
} from '@looma/shared';
import i18n from '../i18n';

function createBrowserTextMeasurer() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  return (text: string, fontSize: number): number => {
    if (!ctx) return text.length * fontSize;
    ctx.font = `500 ${fontSize}px "Inter", "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`;
    return ctx.measureText(text).width;
  };
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').trim() || 'flowchart';
}

export function exportDiagramAsSvg(
  title: string,
  nodes: FlowNodeModel[],
  edges: FlowEdgeModel[],
  options: ExportOptions,
): void {
  const measure = createBrowserTextMeasurer();
  const { svg } = serializeDiagramToSvg(nodes, edges, options, measure);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFileName(title)}.svg`);
}

export async function exportDiagramAsPng(
  title: string,
  nodes: FlowNodeModel[],
  edges: FlowEdgeModel[],
  options: ExportOptions,
): Promise<void> {
  const measure = createBrowserTextMeasurer();
  const { svg, width, height } = serializeDiagramToSvg(
    nodes,
    edges,
    options,
    measure,
  );
  const scale = options.scale ?? 2;

  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = (e) => reject(e);
      el.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    if (options.background === 'white') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    );
    if (!pngBlob) throw new Error(i18n.t('export.failed'));
    triggerDownload(pngBlob, `${sanitizeFileName(title)}@${scale}x.png`);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export function exportDiagramAsJson(
  title: string,
  nodes: FlowNodeModel[],
  edges: FlowEdgeModel[],
): void {
  const payload: DiagramJsonPayload = {
    schemaVersion: 1,
    title,
    nodes,
    edges,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `${sanitizeFileName(title)}.looma.json`);
}

export function parseImportedDiagramJson(rawText: string): DiagramJsonPayload {
  const parsed = JSON.parse(rawText) as unknown;
  const result = diagramJsonSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(
      i18n.t('export.jsonInvalid', {
        reason: result.error.issues[0]?.message || i18n.t('export.jsonMismatch'),
      }),
    );
  }
  return result.data;
}
