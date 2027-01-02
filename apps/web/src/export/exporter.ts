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

async function renderDiagramPng(
  nodes: FlowNodeModel[],
  edges: FlowEdgeModel[],
  options: ExportOptions,
): Promise<{ blob: Blob; width: number; height: number; jpeg: Blob }> {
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

    if (options.background === 'white' || options.background !== 'transparent') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    );
    const jpeg = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.92),
    );
    if (!blob || !jpeg) throw new Error(i18n.t('export.failed'));
    return { blob, width: canvas.width, height: canvas.height, jpeg };
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export async function exportDiagramAsPng(
  title: string,
  nodes: FlowNodeModel[],
  edges: FlowEdgeModel[],
  options: ExportOptions,
): Promise<void> {
  const scale = options.scale ?? 2;
  const { blob } = await renderDiagramPng(nodes, edges, options);
  triggerDownload(blob, `${sanitizeFileName(title)}@${scale}x.png`);
}

export async function copyDiagramToClipboard(
  nodes: FlowNodeModel[],
  edges: FlowEdgeModel[],
  options: ExportOptions,
  kind: 'png' | 'svg',
): Promise<void> {
  if (kind === 'svg') {
    const measure = createBrowserTextMeasurer();
    const { svg } = serializeDiagramToSvg(nodes, edges, options, measure);
    await navigator.clipboard.writeText(svg);
    return;
  }
  const { blob } = await renderDiagramPng(nodes, edges, options);
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function pdfFromJpeg(jpeg: Uint8Array, width: number, height: number): Blob {
  const encoder = new TextEncoder();
  const objs: Uint8Array[] = [];
  const offsets: number[] = [0];
  const add = (s: string | Uint8Array) => {
    objs.push(typeof s === 'string' ? encoder.encode(s) : s);
  };
  add('%PDF-1.4\n');
  const pageW = Math.max(200, Math.round(width * 0.75));
  const pageH = Math.max(200, Math.round(height * 0.75));
  const content = `q ${pageW} 0 0 ${pageH} 0 0 cm /Im0 Do Q\n`;
  const bodies = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Contents 4 0 R /Resources << /XObject << /Im0 5 0 R >> >> >> endobj\n`,
    `4 0 obj << /Length ${encoder.encode(content).length} >> stream\n${content}endstream endobj\n`,
  ];
  let pos = objs[0].length;
  for (const body of bodies) {
    offsets.push(pos);
    add(body);
    pos += encoder.encode(body).length;
  }
  offsets.push(pos);
  add(`5 0 obj << /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >> stream\n`);
  add(jpeg);
  add('\nendstream endobj\n');
  const xrefPos = concatBytes(objs).length;
  add(`xref\n0 6\n0000000000 65535 f \n`);
  for (let i = 1; i <= 5; i += 1) {
    add(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  add(`trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);
  const pdfBytes = concatBytes(objs);
  const pdfCopy = new Uint8Array(pdfBytes.byteLength);
  pdfCopy.set(pdfBytes);
  return new Blob([pdfCopy], { type: 'application/pdf' });
}

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    c ^= data[i];
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function zipStore(files: Array<{ name: string; data: Uint8Array }>): Blob {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const crc = crc32(file.data);
    const local = new Uint8Array(30 + name.length + file.data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, file.data.length, true);
    lv.setUint32(22, file.data.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    local.set(file.data, 30 + name.length);
    locals.push(local);

    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, file.data.length, true);
    cv.setUint32(24, file.data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);
    centrals.push(central);
    offset += local.length;
  }
  const centralSize = centrals.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const zipBytes = concatBytes([...locals, ...centrals, end]);
  const zipCopy = new Uint8Array(zipBytes.byteLength);
  zipCopy.set(zipBytes);
  return new Blob([zipCopy], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

export async function exportDiagramAsPdf(
  title: string,
  nodes: FlowNodeModel[],
  edges: FlowEdgeModel[],
  options: ExportOptions,
): Promise<void> {
  const { jpeg, width, height } = await renderDiagramPng(nodes, edges, {
    ...options,
    background: 'white',
  });
  const bytes = new Uint8Array(await jpeg.arrayBuffer());
  triggerDownload(pdfFromJpeg(bytes, width, height), `${sanitizeFileName(title)}.pdf`);
}

export async function exportDiagramAsPptx(
  title: string,
  nodes: FlowNodeModel[],
  edges: FlowEdgeModel[],
  options: ExportOptions,
): Promise<void> {
  const { blob, width, height } = await renderDiagramPng(nodes, edges, {
    ...options,
    background: 'white',
  });
  const png = new Uint8Array(await blob.arrayBuffer());
  const encoder = new TextEncoder();
  const emuW = Math.round(width * 9525);
  const emuH = Math.round(height * 9525);
  const files = [
    {
      name: '[Content_Types].xml',
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>`,
      ),
    },
    {
      name: '_rels/.rels',
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`,
      ),
    },
    {
      name: 'ppt/presentation.xml',
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst><p:sldSz cx="${emuW}" cy="${emuH}"/></p:presentation>`,
      ),
    },
    {
      name: 'ppt/_rels/presentation.xml.rels',
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>`,
      ),
    },
    {
      name: 'ppt/slides/slide1.xml',
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:pic><p:nvPicPr><p:cNvPr id="2" name="diagram"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emuW}" cy="${emuH}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:spTree></p:cSld></p:sld>`,
      ),
    },
    {
      name: 'ppt/slides/_rels/slide1.xml.rels',
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`,
      ),
    },
    {
      name: 'ppt/slideLayouts/slideLayout1.xml',
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8"?><p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld></p:sldLayout>`,
      ),
    },
    {
      name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`,
      ),
    },
    {
      name: 'ppt/slideMasters/slideMaster1.xml',
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8"?><p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
      ),
    },
    {
      name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels',
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>`,
      ),
    },
    {
      name: 'ppt/theme/theme1.xml',
      data: encoder.encode(
        `<?xml version="1.0" encoding="UTF-8"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Looma"><a:themeElements><a:clrScheme name="Looma"><a:dk1><a:srgbClr val="1F2937"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="111827"/></a:dk2><a:lt2><a:srgbClr val="F3F4F6"/></a:lt2><a:accent1><a:srgbClr val="2563EB"/></a:accent1><a:accent2><a:srgbClr val="059669"/></a:accent2><a:accent3><a:srgbClr val="D97706"/></a:accent3><a:accent4><a:srgbClr val="DC2626"/></a:accent4><a:accent5><a:srgbClr val="7C3AED"/></a:accent5><a:accent6><a:srgbClr val="0891B2"/></a:accent6><a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="1D4ED8"/></a:folHlink></a:clrScheme><a:fontScheme name="Looma"><a:majorFont><a:latin typeface="Calibri"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme><a:fmtScheme name="Looma"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`,
      ),
    },
    { name: 'ppt/media/image1.png', data: png },
  ];
  triggerDownload(zipStore(files), `${sanitizeFileName(title)}.pptx`);
}

export function exportDiagramAsJson(
  title: string,
  nodes: FlowNodeModel[],
  edges: FlowEdgeModel[],
  diagramType: DiagramJsonPayload['diagramType'] = 'flowchart',
): void {
  const payload: DiagramJsonPayload = {
    schemaVersion: 3,
    title,
    diagramType,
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
  return {
    ...result.data,
    diagramType: result.data.diagramType ?? 'flowchart',
  };
}
