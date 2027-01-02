import { FONT_STACKS, lineDasharray } from './constants.js';
import { getNodeKindSpec, isNodeKind } from './node-kinds.js';
import { normalizeFlowEdge, normalizeFlowNode } from './diagram-normalize.js';
import { freedrawSvgPath } from './freedraw.js';
import {
  pointsToPath,
  roughEllipsePath,
  roughLinePath,
  roughRectPath,
} from './rough.js';
import type {
  ArrowType,
  ExportOptions,
  FlowEdgeModel,
  FlowNodeModel,
  HandlePosition,
} from './types.js';

export function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function svgFontFamily(stack: string): string {
  return escapeXml(stack.replace(/"/g, "'"));
}

function estimateCharWidth(ch: string, fontSize: number): number {
  const code = ch.charCodeAt(0);
  // CJK and full-width characters approximate 1em; Latin/digits approximate 0.56em
  if (code > 0x2e7f) {
    return fontSize * 1.02;
  }
  if (ch === ' ') return fontSize * 0.32;
  return fontSize * 0.58;
}

export function wrapTextLines(
  text: string,
  maxWidth: number,
  fontSize = 14,
  measure?: (str: string) => number,
): string[] {
  const safeMax = Math.max(maxWidth, fontSize * 2);
  const measureWidth =
    measure ??
    ((s: string) => {
      let w = 0;
      for (const ch of s) w += estimateCharWidth(ch, fontSize);
      return w;
    });

  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const ch of para) {
      const candidate = current + ch;
      if (current.length > 0 && measureWidth(candidate) > safeMax) {
        lines.push(current);
        current = ch;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [''];
}

function getAbsolutePosition(
  node: FlowNodeModel,
  byId: Map<string, FlowNodeModel>,
): { x: number; y: number } {
  let x = node.x;
  let y = node.y;
  let parentId = node.parentId;
  const seen = new Set<string>([node.id]);
  while (parentId && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = byId.get(parentId);
    if (!parent) break;
    x += parent.x;
    y += parent.y;
    parentId = parent.parentId;
  }
  return { x, y };
}

function getHandlePoint(
  node: FlowNodeModel,
  pos: { x: number; y: number },
  handle: HandlePosition,
): { x: number; y: number } {
  switch (handle) {
    case 'top':
      return { x: pos.x + node.width / 2, y: pos.y };
    case 'right':
      return { x: pos.x + node.width, y: pos.y + node.height / 2 };
    case 'bottom':
      return { x: pos.x + node.width / 2, y: pos.y + node.height };
    case 'left':
      return { x: pos.x, y: pos.y + node.height / 2 };
  }
}

function handleDir(handle: HandlePosition): { dx: number; dy: number } {
  switch (handle) {
    case 'top':
      return { dx: 0, dy: -1 };
    case 'right':
      return { dx: 1, dy: 0 };
    case 'bottom':
      return { dx: 0, dy: 1 };
    case 'left':
      return { dx: -1, dy: 0 };
  }
}

function buildEdgePath(
  edge: FlowEdgeModel,
  sp: { x: number; y: number },
  tp: { x: number; y: number },
): { d: string; labelX: number; labelY: number; points: Array<{ x: number; y: number }> } {
  if (edge.routeType === 'straight') {
    return {
      d: `M ${sp.x} ${sp.y} L ${tp.x} ${tp.y}`,
      labelX: (sp.x + tp.x) / 2,
      labelY: (sp.y + tp.y) / 2,
      points: [sp, tp],
    };
  }

  const sd = handleDir(edge.sourceHandle);
  const td = handleDir(edge.targetHandle);
  const dist = Math.hypot(tp.x - sp.x, tp.y - sp.y);
  const offset = Math.max(28, Math.min(80, dist * 0.35));

  if (edge.routeType === 'bezier') {
    const c1 = { x: sp.x + sd.dx * offset, y: sp.y + sd.dy * offset };
    const c2 = { x: tp.x + td.dx * offset, y: tp.y + td.dy * offset };
    const lx = 0.125 * sp.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * tp.x;
    const ly = 0.125 * sp.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * tp.y;
    return {
      d: `M ${sp.x} ${sp.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${tp.x} ${tp.y}`,
      labelX: lx,
      labelY: ly,
      points: [sp, c1, c2, tp],
    };
  }

  // Orthogonal smoothstep routing
  const stub = 20;
  const s1 = { x: sp.x + sd.dx * stub, y: sp.y + sd.dy * stub };
  const t1 = { x: tp.x + td.dx * stub, y: tp.y + td.dy * stub };
  const pts: Array<{ x: number; y: number }> = [sp, s1];

  const sHoriz = sd.dx !== 0;
  const tHoriz = td.dx !== 0;

  if (sHoriz && tHoriz) {
    const midX = (s1.x + t1.x) / 2;
    pts.push({ x: midX, y: s1.y }, { x: midX, y: t1.y });
  } else if (!sHoriz && !tHoriz) {
    const midY = (s1.y + t1.y) / 2;
    pts.push({ x: s1.x, y: midY }, { x: t1.x, y: midY });
  } else if (sHoriz && !tHoriz) {
    pts.push({ x: t1.x, y: s1.y });
  } else {
    pts.push({ x: s1.x, y: t1.y });
  }
  pts.push(t1, tp);

  // Deduplicate adjacent identical points
  const clean: Array<{ x: number; y: number }> = [pts[0]];
  for (let i = 1; i < pts.length; i += 1) {
    const prev = clean[clean.length - 1];
    if (Math.abs(pts[i].x - prev.x) > 0.5 || Math.abs(pts[i].y - prev.y) > 0.5) {
      clean.push(pts[i]);
    }
  }

  const d = clean
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  // Label positioned at midpoint of longest segment
  let bestLen = -1;
  let lx = (sp.x + tp.x) / 2;
  let ly = (sp.y + tp.y) / 2;
  for (let i = 0; i < clean.length - 1; i += 1) {
    const segLen = Math.hypot(clean[i + 1].x - clean[i].x, clean[i + 1].y - clean[i].y);
    if (segLen > bestLen) {
      bestLen = segLen;
      lx = (clean[i].x + clean[i + 1].x) / 2;
      ly = (clean[i].y + clean[i + 1].y) / 2;
    }
  }

  return { d, labelX: lx, labelY: ly, points: clean };
}

function colorId(color: string): string {
  return color.replace(/[^a-zA-Z0-9]/g, '') || 'default';
}

function markerRef(arrow: ArrowType, stroke: string): string {
  if (arrow === 'none') return '';
  return `url(#${arrow}-${colorId(stroke)})`;
}

export interface SerializedSvgResult {
  svg: string;
  width: number;
  height: number;
}

export function serializeDiagramToSvg(
  allNodes: FlowNodeModel[],
  allEdges: FlowEdgeModel[],
  options: ExportOptions,
  measureText?: (text: string, fontSize: number) => number,
): SerializedSvgResult {
  const padding = options.padding ?? 24;
  const allById = new Map(allNodes.map((n) => [n.id, n]));

  const selectedSet =
    options.scope === 'selection' && options.selectedNodeIds?.length
      ? new Set(options.selectedNodeIds)
      : null;

  const nodes = (selectedSet
    ? allNodes.filter((n) => selectedSet.has(n.id))
    : allNodes
  ).map(normalizeFlowNode);
  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges = allEdges
    .filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target))
    .map(normalizeFlowEdge);

  if (nodes.length === 0) {
    const emptySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">${
      options.background === 'white'
        ? '<rect width="320" height="180" fill="#FFFFFF"/>'
        : ''
    }</svg>`;
    return { svg: emptySvg, width: 320, height: 180 };
  }

  const absPos = new Map<string, { x: number; y: number }>();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const node of nodes) {
    const p = getAbsolutePosition(node, allById);
    absPos.set(node.id, p);
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + node.width);
    maxY = Math.max(maxY, p.y + node.height);
  }

  const edgeGeoms = edges.map((edge) => {
    const src = allById.get(edge.source)!;
    const tgt = allById.get(edge.target)!;
    const sp = getHandlePoint(src, absPos.get(src.id)!, edge.sourceHandle);
    const tp = getHandlePoint(tgt, absPos.get(tgt.id)!, edge.targetHandle);
    const geom = buildEdgePath(edge, sp, tp);
    for (const pt of geom.points) {
      minX = Math.min(minX, pt.x - 10);
      minY = Math.min(minY, pt.y - 10);
      maxX = Math.max(maxX, pt.x + 10);
      maxY = Math.max(maxY, pt.y + 10);
    }
    return { edge, geom };
  });

  const vbX = Math.floor(minX - padding);
  const vbY = Math.floor(minY - padding);
  const vbW = Math.max(120, Math.ceil(maxX - minX + padding * 2));
  const vbH = Math.max(80, Math.ceil(maxY - minY + padding * 2));

  // Collect unique marker definitions
  const markerColors = new Set<string>();
  for (const { edge } of edgeGeoms) {
    if (edge.startArrow !== 'none' || edge.endArrow !== 'none') {
      markerColors.add(edge.stroke || '#4B5563');
    }
  }
  for (const node of nodes) {
    if (node.type === 'line' && node.arrowEnd) {
      markerColors.add(node.style.stroke || '#1F2937');
    }
  }

  const defsParts: string[] = [];
  for (const color of markerColors) {
    const cid = colorId(color);
    const safeColor = escapeXml(color);
    defsParts.push(
      `<marker id="arrowClosed-${cid}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="${safeColor}"/></marker>`,
      `<marker id="arrowOpen-${cid}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 1.5 1.5 L 8.5 5 L 1.5 8.5" fill="none" stroke="${safeColor}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker>`,
    );
  }

  const fontStack = svgFontFamily(FONT_STACKS.sans);

  const isContainer = (type: string) =>
    isNodeKind(type) && getNodeKindSpec(type).interaction.container;
  const frames = nodes
    .filter((n) => isContainer(n.type))
    .sort((a, b) => a.zIndex - b.zIndex);
  const regularNodes = nodes
    .filter((n) => !isContainer(n.type))
    .sort((a, b) => a.zIndex - b.zIndex);

  const fillPaint = (node: FlowNodeModel): string => {
    const style = node.style;
    if (style.fillStyle === 'none') return 'none';
    if (style.fillStyle === 'hachure' || style.fillStyle === 'crossHatch') {
      const pid = `fill-${style.fillStyle}-${colorId(style.fill)}`;
      if (!defsParts.includes(`id="${pid}"`)) {
        const hatch = escapeXml(style.stroke || '#1F2937');
        const bg = escapeXml(style.fill || '#FFFFFF');
        const cross =
          style.fillStyle === 'crossHatch'
            ? `<path d="M 0 8 L 8 0 M -2 2 L 2 -2 M 6 10 L 10 6" stroke="${hatch}" stroke-width="1"/>`
            : '';
        defsParts.push(
          `<pattern id="${pid}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="${bg}"/><path d="M 0 8 L 8 0 M -2 2 L 2 -2 M 6 10 L 10 6" stroke="${hatch}" stroke-width="1"/>${cross}</pattern>`,
        );
      }
      return `url(#${pid})`;
    }
    return escapeXml(style.fill || '#FFFFFF');
  };

  const renderNodeSvg = (raw: FlowNodeModel): string => {
    const node = raw;
    const p = absPos.get(node.id)!;
    const { width: w, height: h, style } = node;
    const fill = fillPaint(node);
    const stroke = escapeXml(style.stroke || '#1F2937');
    const textColor = escapeXml(style.textColor || '#1F2937');
    const sw = style.strokeWidth || 1.5;
    const dashVal = lineDasharray(style.lineStyle);
    const dash = dashVal ? ` stroke-dasharray="${dashVal}"` : '';
    const opacity = style.opacity ?? 1;
    const roughness = style.roughness ?? 0;
    const nodeFont = svgFontFamily(FONT_STACKS[style.fontFamily ?? 'sans']);

    let shapeSvg = '';
    const render = isNodeKind(node.type) ? getNodeKindSpec(node.type).render : 'rect';
    if (render === 'frame' || render === 'pool' || render === 'lane' || render === 'ganttAxis') {
      const dashArray = render === 'frame' ? '6 4' : undefined;
      shapeSvg =
        roughness > 0
          ? `<path d="${roughRectPath(p.x, p.y, w, h, node.id, roughness)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dashArray ? ` stroke-dasharray="${dashArray}"` : ''}/>`
          : `<rect x="${p.x}" y="${p.y}" width="${w}" height="${h}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dashArray ? ` stroke-dasharray="${dashArray}"` : ''}/>`;
      if (render === 'pool' || render === 'lane') {
        shapeSvg += `<rect x="${p.x}" y="${p.y}" width="28" height="${h}" fill="${stroke}" opacity="0.08"/>`;
      }
      if (!options.thumbnailMode && node.text.trim()) {
        shapeSvg += `<text x="${p.x + 14}" y="${p.y + 22}" font-family="${nodeFont}" font-size="${style.fontSize ?? 12}" font-weight="500" fill="${textColor}">${escapeXml(node.text)}</text>`;
      }
      return `<g opacity="${opacity}">${shapeSvg}</g>`;
    }

    switch (node.type) {
      case 'startEnd':
        shapeSvg =
          roughness > 0
            ? `<path d="${roughEllipsePath(p.x + w / 2, p.y + h / 2, w / 2, h / 2, node.id, roughness)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`
            : `<rect x="${p.x}" y="${p.y}" width="${w}" height="${h}" rx="${Math.min(w, h) / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`;
        break;
      case 'ellipse':
      case 'umlUseCase':
      case 'erAttribute':
        shapeSvg = `<path d="${roughEllipsePath(p.x + w / 2, p.y + h / 2, w / 2, h / 2, node.id, roughness)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`;
        break;
      case 'process':
      case 'rect':
      case 'topic':
      case 'bpmnTask':
      case 'umlComponent':
      case 'sticky':
      case 'embed':
        shapeSvg =
          roughness > 0
            ? `<path d="${roughRectPath(p.x, p.y, w, h, node.id, roughness)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`
            : `<rect x="${p.x}" y="${p.y}" width="${w}" height="${h}" rx="${node.type === 'sticky' ? 4 : 7}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`;
        break;
      case 'decision':
      case 'erRelation': {
        const pts = `${p.x + w / 2},${p.y} ${p.x + w},${p.y + h / 2} ${p.x + w / 2},${p.y + h} ${p.x},${p.y + h / 2}`;
        shapeSvg = `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"${dash}/>`;
        break;
      }
      case 'io': {
        const skew = Math.min(18, w * 0.14);
        const pts = `${p.x + skew},${p.y} ${p.x + w},${p.y} ${p.x + w - skew},${p.y + h} ${p.x},${p.y + h}`;
        shapeSvg = `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"${dash}/>`;
        break;
      }
      case 'subprocess': {
        const inset = 12;
        shapeSvg =
          `<rect x="${p.x}" y="${p.y}" width="${w}" height="${h}" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>` +
          `<line x1="${p.x + inset}" y1="${p.y}" x2="${p.x + inset}" y2="${p.y + h}" stroke="${stroke}" stroke-width="${sw}"/>` +
          `<line x1="${p.x + w - inset}" y1="${p.y}" x2="${p.x + w - inset}" y2="${p.y + h}" stroke="${stroke}" stroke-width="${sw}"/>`;
        break;
      }
      case 'text':
        shapeSvg = '';
        break;
      case 'image': {
        const src = node.imageSrc ? escapeXml(node.imageSrc) : '';
        const crop = node.crop;
        if (src) {
          const clipId = `clip-${node.id.replace(/[^a-zA-Z0-9]/g, '')}`;
          defsParts.push(
            `<clipPath id="${clipId}"><rect x="${p.x}" y="${p.y}" width="${w}" height="${h}" rx="6"/></clipPath>`,
          );
          if (crop) {
            const ix = p.x - (crop.x / crop.width) * w;
            const iy = p.y - (crop.y / crop.height) * h;
            const iw = w / crop.width;
            const ih = h / crop.height;
            shapeSvg = `<image href="${src}" x="${ix}" y="${iy}" width="${iw}" height="${ih}" clip-path="url(#${clipId})" preserveAspectRatio="none"/>`;
          } else {
            shapeSvg = `<image href="${src}" x="${p.x}" y="${p.y}" width="${w}" height="${h}" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid slice"/>`;
          }
        } else {
          shapeSvg = `<rect x="${p.x}" y="${p.y}" width="${w}" height="${h}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
        }
        break;
      }
      case 'freedraw': {
        const d = freedrawSvgPath(node.points ?? [], sw, p.x, p.y);
        shapeSvg = d ? `<path d="${d}" fill="${stroke}" stroke="none"/>` : '';
        break;
      }
      case 'line': {
        const pts = node.points && node.points.length >= 2
          ? node.points
          : [
              { x: 0, y: h / 2 },
              { x: w, y: h / 2 },
            ];
        const d = pts
          .map((pt, i) =>
            i === 0
              ? `M ${p.x + pt.x} ${p.y + pt.y}`
              : roughness > 0
                ? roughLinePath(
                    p.x + pts[i - 1].x,
                    p.y + pts[i - 1].y,
                    p.x + pt.x,
                    p.y + pt.y,
                    `${node.id}-${i}`,
                    roughness,
                  ).replace(/^M [^ ]+ [^ ]+ /, 'L ')
                : `L ${p.x + pt.x} ${p.y + pt.y}`,
          )
          .join(' ');
        const marker = node.arrowEnd
          ? ` marker-end="url(#arrowClosed-${colorId(style.stroke || '#1F2937')})"`
          : '';
        if (node.arrowEnd) {
          markerColors.add(style.stroke || '#1F2937');
        }
        shapeSvg = `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${dash}${marker}/>`;
        break;
      }
      case 'orgPerson':
      case 'erEntity':
      case 'umlClass':
      case 'umlPackage':
      case 'umlNote': {
        shapeSvg = `<rect x="${p.x}" y="${p.y}" width="${w}" height="${h}" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`;
        if (node.type === 'umlClass' || node.type === 'orgPerson') {
          shapeSvg += `<line x1="${p.x}" y1="${p.y + 28}" x2="${p.x + w}" y2="${p.y + 28}" stroke="${stroke}" stroke-width="${sw}"/>`;
        }
        if (node.type === 'umlClass') {
          shapeSvg += `<line x1="${p.x}" y1="${p.y + h * 0.62}" x2="${p.x + w}" y2="${p.y + h * 0.62}" stroke="${stroke}" stroke-width="${sw}"/>`;
        }
        if (node.type === 'umlPackage') {
          shapeSvg += `<rect x="${p.x}" y="${p.y}" width="${Math.min(72, w * 0.4)}" height="18" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
        }
        break;
      }
      case 'umlActor': {
        const cx = p.x + w / 2;
        shapeSvg =
          `<circle cx="${cx}" cy="${p.y + 16}" r="10" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>` +
          `<line x1="${cx}" y1="${p.y + 26}" x2="${cx}" y2="${p.y + 62}" stroke="${stroke}" stroke-width="${sw}"/>` +
          `<line x1="${cx - 18}" y1="${p.y + 40}" x2="${cx + 18}" y2="${p.y + 40}" stroke="${stroke}" stroke-width="${sw}"/>` +
          `<line x1="${cx}" y1="${p.y + 62}" x2="${cx - 14}" y2="${p.y + 86}" stroke="${stroke}" stroke-width="${sw}"/>` +
          `<line x1="${cx}" y1="${p.y + 62}" x2="${cx + 14}" y2="${p.y + 86}" stroke="${stroke}" stroke-width="${sw}"/>`;
        break;
      }
      case 'bpmnStart':
      case 'bpmnEvent':
        shapeSvg = `<circle cx="${p.x + w / 2}" cy="${p.y + h / 2}" r="${Math.min(w, h) / 2 - 1}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
        break;
      case 'bpmnEnd':
        shapeSvg = `<circle cx="${p.x + w / 2}" cy="${p.y + h / 2}" r="${Math.min(w, h) / 2 - 1}" fill="${fill}" stroke="${stroke}" stroke-width="${Math.max(sw, 3)}"/>`;
        break;
      case 'bpmnGateway':
      case 'bpmnParallel': {
        const pts = `${p.x + w / 2},${p.y} ${p.x + w},${p.y + h / 2} ${p.x + w / 2},${p.y + h} ${p.x},${p.y + h / 2}`;
        const mark = node.type === 'bpmnParallel' ? '+' : '×';
        shapeSvg =
          `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>` +
          `<text x="${p.x + w / 2}" y="${p.y + h / 2 + 5}" text-anchor="middle" font-size="16" fill="${textColor}">${mark}</text>`;
        break;
      }
      case 'ganttTask':
        shapeSvg = `<rect x="${p.x}" y="${p.y}" width="${w}" height="${h}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
        break;
      case 'ganttMilestone': {
        const cx = p.x + w / 2;
        const cy = p.y + h / 2;
        const r = Math.min(w, h) / 2 - 1;
        shapeSvg = `<polygon points="${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
        break;
      }
      default:
        shapeSvg = `<rect x="${p.x}" y="${p.y}" width="${w}" height="${h}" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`;
        break;
    }

    if (node.type === 'embed' && !options.thumbnailMode) {
      const label = escapeXml(node.embedUrl || node.text || 'embed');
      shapeSvg += `<text x="${p.x + 12}" y="${p.y + 22}" font-family="${nodeFont}" font-size="12" fill="${textColor}">${label}</text>`;
    }

    let body = shapeSvg;
    if (!options.thumbnailMode && node.text.trim() && node.type !== 'freedraw' && node.type !== 'line' && node.type !== 'image') {
      const fontSize = style.fontSize ?? 14;
      const lineHeight = Math.round(fontSize * 1.4);
      const textMaxW =
        node.type === 'decision' || node.type === 'erRelation'
          ? w * 0.56
          : node.type === 'io'
            ? w - 42
            : node.type === 'subprocess'
              ? w - 36
              : w - 20;
      const lines = wrapTextLines(
        node.text,
        textMaxW,
        fontSize,
        measureText ? (s) => measureText(s, fontSize) : undefined,
      );

      const anchor =
        style.textAlign === 'left'
          ? 'start'
          : style.textAlign === 'right'
            ? 'end'
            : 'middle';
      const textX =
        style.textAlign === 'left'
          ? p.x + 12
          : style.textAlign === 'right'
            ? p.x + w - 12
            : p.x + w / 2;

      const totalTextH = lines.length * lineHeight;
      const firstBaselineY =
        node.type === 'sticky'
          ? p.y + 22
          : p.y + (h - totalTextH) / 2 + fontSize + 1;
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="${textX.toFixed(1)}" dy="${idx === 0 ? 0 : lineHeight}">${escapeXml(line)}</tspan>`,
        )
        .join('');

      body += `<text x="${textX.toFixed(1)}" y="${firstBaselineY.toFixed(1)}" text-anchor="${anchor}" font-family="${nodeFont}" font-size="${fontSize}" font-weight="500" fill="${textColor}">${tspans}</text>`;
    }

    if (node.hyperlink) {
      body = `<a href="${escapeXml(node.hyperlink)}" target="_blank">${body}</a>`;
    }
    return `<g opacity="${opacity}">${body}</g>`;
  };

  const renderEdgeSvg = ({
    edge,
    geom,
  }: {
    edge: FlowEdgeModel;
    geom: ReturnType<typeof buildEdgePath>;
  }): string => {
    const stroke = escapeXml(edge.stroke || '#4B5563');
    const sw = edge.strokeWidth || 1.5;
    const dashVal = lineDasharray(edge.lineStyle);
    const dash = dashVal ? ` stroke-dasharray="${dashVal}"` : '';
    const mStart = markerRef(edge.startArrow, edge.stroke || '#4B5563');
    const mEnd = markerRef(edge.endArrow, edge.stroke || '#4B5563');
    const markerAttrs =
      (mStart ? ` marker-start="${mStart}"` : '') +
      (mEnd ? ` marker-end="${mEnd}"` : '');
    const opacity = edge.opacity ?? 1;

    let svg = `<path d="${geom.d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"${dash}${markerAttrs}/>`;

    if (!options.thumbnailMode && edge.label.trim()) {
      const fontSize = 12.5;
      const labelW =
        (measureText
          ? measureText(edge.label, fontSize)
          : edge.label.length * fontSize * 0.9) + 14;
      const labelH = 22;
      const bgFill = options.background === 'white' ? '#FFFFFF' : '#FAFAFA';
      svg +=
        `<rect x="${(geom.labelX - labelW / 2).toFixed(1)}" y="${(geom.labelY - labelH / 2).toFixed(1)}" width="${labelW.toFixed(1)}" height="${labelH}" rx="4" fill="${bgFill}"/>` +
        `<text x="${geom.labelX.toFixed(1)}" y="${(geom.labelY + 4.5).toFixed(1)}" text-anchor="middle" font-family="${fontStack}" font-size="${fontSize}" fill="#4B5563">${escapeXml(edge.label)}</text>`;
    }
    return svg;
  };

  const bgRect =
    options.background === 'white'
      ? `<rect x="${vbX}" y="${vbY}" width="${vbW}" height="${vbH}" fill="#FFFFFF"/>`
      : '';

  const frameSvg = frames.map(renderNodeSvg).join('');
  const edgeSvg = edgeGeoms.map(renderEdgeSvg).join('');
  const nodeSvg = regularNodes.map(renderNodeSvg).join('');

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${vbW}" height="${vbH}" viewBox="${vbX} ${vbY} ${vbW} ${vbH}">`,
    defsParts.length ? `<defs>${defsParts.join('')}</defs>` : '',
    bgRect,
    frameSvg,
    edgeSvg,
    nodeSvg,
    '</svg>',
  ].join('');

  return { svg, width: vbW, height: vbH };
}
