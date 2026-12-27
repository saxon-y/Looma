import * as Y from 'yjs';
import {
  NODE_DEFAULTS,
  serializeDiagramToSvg,
  normalizeFlowEdge,
  normalizeFlowNode,
  normalizeNodeStyle,
  type ArrowType,
  type EdgeRouteType,
  type FlowEdgeModel,
  type FlowNodeModel,
  type FlowNodeType,
  type HandlePosition,
  type LineStyle,
  type AppLocale,
  DEFAULT_LOCALE,
  DEMO_DIAGRAM_TEXT,
} from '@looma/shared';

export const REMOTE_RESTORE_ORIGIN = 'looma-server-restore';

export function readDiagramFromYDoc(ydoc: Y.Doc): {
  nodes: FlowNodeModel[];
  edges: FlowEdgeModel[];
} {
  const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
  const yEdges = ydoc.getMap<Y.Map<unknown>>('edges');

  const nodes: FlowNodeModel[] = [];
  yNodes.forEach((nMap, id) => {
    if (!(nMap instanceof Y.Map)) return;
    const type = ((nMap.get('type') as FlowNodeType) || 'process') as FlowNodeType;
    const def = NODE_DEFAULTS[type] ?? NODE_DEFAULTS.process;
    const styleMap = nMap.get('style');
    const getStyle = <T>(k: string, fallback: T): T =>
      styleMap instanceof Y.Map && styleMap.get(k) !== undefined
        ? (styleMap.get(k) as T)
        : fallback;

    const rawText = nMap.get('text');
    const text =
      rawText instanceof Y.Text
        ? rawText.toString()
        : typeof rawText === 'string'
          ? rawText
          : '';

    nodes.push(
      normalizeFlowNode({
        id: String(nMap.get('id') ?? id),
        type,
        x: Number(nMap.get('x') ?? 0),
        y: Number(nMap.get('y') ?? 0),
        width: Number(nMap.get('width') ?? def.width),
        height: Number(nMap.get('height') ?? def.height),
        text,
        style: normalizeNodeStyle(
          {
            fill: getStyle('fill', def.fill),
            stroke: getStyle('stroke', def.stroke),
            textColor: getStyle('textColor', def.textColor),
            strokeWidth: getStyle<1 | 1.5 | 2>('strokeWidth', 1.5),
            lineStyle: getStyle<LineStyle>('lineStyle', def.lineStyle),
            textAlign: getStyle('textAlign', type === 'frame' ? 'left' : 'center'),
            opacity: getStyle('opacity', 1),
            fontFamily: getStyle('fontFamily', 'sans'),
            fontSize: getStyle('fontSize', type === 'frame' ? 12 : 14),
            fillStyle: getStyle('fillStyle', 'solid'),
            roughness: getStyle('roughness', 0),
          },
          type,
        ),
        parentId: (nMap.get('parentId') as string | null) ?? null,
        groupId: (nMap.get('groupId') as string | null) ?? null,
        zIndex: Number(nMap.get('zIndex') ?? (type === 'frame' ? 0 : 10)),
        hyperlink: (nMap.get('hyperlink') as string | null) ?? null,
        points: nMap.get('points') as FlowNodeModel['points'],
        imageSrc: (nMap.get('imageSrc') as string | null) ?? null,
        crop: (nMap.get('crop') as FlowNodeModel['crop']) ?? null,
        embedUrl: (nMap.get('embedUrl') as string | null) ?? null,
        arrowEnd: Boolean(nMap.get('arrowEnd')),
      }),
    );
  });

  const edges: FlowEdgeModel[] = [];
  yEdges.forEach((eMap, id) => {
    if (!(eMap instanceof Y.Map)) return;
    const rawLabel = eMap.get('label');
    const label =
      rawLabel instanceof Y.Text
        ? rawLabel.toString()
        : typeof rawLabel === 'string'
          ? rawLabel
          : '';

    edges.push(
      normalizeFlowEdge({
        id: String(eMap.get('id') ?? id),
        source: String(eMap.get('source') ?? ''),
        sourceHandle: (eMap.get('sourceHandle') as HandlePosition) ?? 'bottom',
        target: String(eMap.get('target') ?? ''),
        targetHandle: (eMap.get('targetHandle') as HandlePosition) ?? 'top',
        routeType: (eMap.get('routeType') as EdgeRouteType) ?? 'smoothstep',
        lineStyle: (eMap.get('lineStyle') as LineStyle) ?? 'solid',
        stroke: String(eMap.get('stroke') ?? '#4B5563'),
        strokeWidth: ((eMap.get('strokeWidth') as 1 | 1.5 | 2) ?? 1.5),
        startArrow: (eMap.get('startArrow') as ArrowType) ?? 'none',
        endArrow: (eMap.get('endArrow') as ArrowType) ?? 'arrowClosed',
        label,
        opacity: Number(eMap.get('opacity') ?? 1),
        roughness: (eMap.get('roughness') as FlowEdgeModel['roughness']) ?? 0,
      }),
    );
  });

  return { nodes, edges };
}

function replaceYText(yText: Y.Text, nextValue: string): void {
  const current = yText.toString();
  if (current === nextValue) return;
  if (current.length > 0) {
    yText.delete(0, current.length);
  }
  if (nextValue.length > 0) {
    yText.insert(0, nextValue);
  }
}

export function applyDiagramToYDoc(
  ydoc: Y.Doc,
  nodes: FlowNodeModel[],
  edges: FlowEdgeModel[],
  origin: unknown = REMOTE_RESTORE_ORIGIN,
): void {
  const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
  const yEdges = ydoc.getMap<Y.Map<unknown>>('edges');

  ydoc.transact(() => {
    const nextNodeIds = new Set(nodes.map((n) => n.id));
    for (const key of Array.from(yNodes.keys())) {
      if (!nextNodeIds.has(key)) {
        yNodes.delete(key);
      }
    }

    for (const node of nodes) {
      let nMap = yNodes.get(node.id);
      if (!(nMap instanceof Y.Map)) {
        nMap = new Y.Map<unknown>();
        yNodes.set(node.id, nMap);
      }
      nMap.set('id', node.id);
      nMap.set('type', node.type);
      nMap.set('x', node.x);
      nMap.set('y', node.y);
      nMap.set('width', node.width);
      nMap.set('height', node.height);
      nMap.set('parentId', node.parentId);
      nMap.set('groupId', node.groupId);
      nMap.set('zIndex', node.zIndex);

      let yText = nMap.get('text');
      if (!(yText instanceof Y.Text)) {
        yText = new Y.Text();
        nMap.set('text', yText);
      }
      replaceYText(yText as Y.Text, node.text);

      let styleMap = nMap.get('style');
      if (!(styleMap instanceof Y.Map)) {
        styleMap = new Y.Map<unknown>();
        nMap.set('style', styleMap);
      }
      const style = normalizeNodeStyle(node.style, node.type);
      (styleMap as Y.Map<unknown>).set('fill', style.fill);
      (styleMap as Y.Map<unknown>).set('stroke', style.stroke);
      (styleMap as Y.Map<unknown>).set('textColor', style.textColor);
      (styleMap as Y.Map<unknown>).set('strokeWidth', style.strokeWidth);
      (styleMap as Y.Map<unknown>).set('lineStyle', style.lineStyle);
      (styleMap as Y.Map<unknown>).set('textAlign', style.textAlign);
      (styleMap as Y.Map<unknown>).set('opacity', style.opacity ?? 1);
      (styleMap as Y.Map<unknown>).set('fontFamily', style.fontFamily ?? 'sans');
      (styleMap as Y.Map<unknown>).set('fontSize', style.fontSize ?? 14);
      (styleMap as Y.Map<unknown>).set('fillStyle', style.fillStyle ?? 'solid');
      (styleMap as Y.Map<unknown>).set('roughness', style.roughness ?? 0);
      nMap.set('hyperlink', node.hyperlink ?? null);
      nMap.set('points', node.points ?? null);
      nMap.set('imageSrc', node.imageSrc ?? null);
      nMap.set('crop', node.crop ?? null);
      nMap.set('embedUrl', node.embedUrl ?? null);
      nMap.set('arrowEnd', Boolean(node.arrowEnd));
    }

    const nextEdgeIds = new Set(edges.map((e) => e.id));
    for (const key of Array.from(yEdges.keys())) {
      if (!nextEdgeIds.has(key)) {
        yEdges.delete(key);
      }
    }

    for (const edge of edges) {
      let eMap = yEdges.get(edge.id);
      if (!(eMap instanceof Y.Map)) {
        eMap = new Y.Map<unknown>();
        yEdges.set(edge.id, eMap);
      }
      eMap.set('id', edge.id);
      eMap.set('source', edge.source);
      eMap.set('sourceHandle', edge.sourceHandle);
      eMap.set('target', edge.target);
      eMap.set('targetHandle', edge.targetHandle);
      eMap.set('routeType', edge.routeType);
      eMap.set('lineStyle', edge.lineStyle);
      eMap.set('stroke', edge.stroke);
      eMap.set('strokeWidth', edge.strokeWidth);
      eMap.set('startArrow', edge.startArrow);
      eMap.set('endArrow', edge.endArrow);
      eMap.set('opacity', edge.opacity ?? 1);
      eMap.set('roughness', edge.roughness ?? 0);

      let yLabel = eMap.get('label');
      if (!(yLabel instanceof Y.Text)) {
        yLabel = new Y.Text();
        eMap.set('label', yLabel);
      }
      replaceYText(yLabel as Y.Text, edge.label);
    }
  }, origin);
}

export function buildThumbnailSvgFromYDoc(ydoc: Y.Doc): string {
  const { nodes, edges } = readDiagramFromYDoc(ydoc);
  const full = serializeDiagramToSvg(nodes, edges, {
    scope: 'all',
    background: 'white',
    padding: 20,
    thumbnailMode: false,
  });
  if (full.svg.length <= 24_000) {
    return full.svg;
  }
  return serializeDiagramToSvg(nodes, edges, {
    scope: 'all',
    background: 'white',
    padding: 20,
    thumbnailMode: true,
  }).svg;
}

export function createDiagramState(
  nodes: FlowNodeModel[],
  edges: FlowEdgeModel[],
): {
  crdtState: Buffer;
  thumbnailSvg: string;
} {
  const ydoc = new Y.Doc();
  applyDiagramToYDoc(ydoc, nodes, edges);
  const crdtState = Buffer.from(Y.encodeStateAsUpdate(ydoc));
  const thumbnailSvg = buildThumbnailSvgFromYDoc(ydoc);
  ydoc.destroy();
  return { crdtState, thumbnailSvg };
}

export function createDemoDiagramState(locale: AppLocale = DEFAULT_LOCALE): {
  crdtState: Buffer;
  thumbnailSvg: string;
} {
  const copy = DEMO_DIAGRAM_TEXT[locale];
  const nodes: FlowNodeModel[] = [
    {
      id: 'demo-frame-1',
      type: 'frame',
      x: 110,
      y: 165,
      width: 640,
      height: 360,
      text: copy.frame,
      style: {
        fill: 'rgba(255,255,255,0.45)',
        stroke: '#CBD5E1',
        textColor: '#64748B',
        strokeWidth: 1.5,
        lineStyle: 'dashed',
        textAlign: 'left',
      },
      parentId: null,
      groupId: null,
      zIndex: 0,
    },
    {
      id: 'demo-start',
      type: 'startEnd',
      x: 356,
      y: 60,
      width: 148,
      height: 46,
      text: copy.start,
      style: {
        fill: '#FFFFFF',
        stroke: '#1F2937',
        textColor: '#1F2937',
        strokeWidth: 1.5,
        lineStyle: 'solid',
        textAlign: 'center',
      },
      parentId: null,
      groupId: null,
      zIndex: 10,
    },
    {
      id: 'demo-validate',
      type: 'process',
      x: 236,
      y: 45,
      width: 168,
      height: 54,
      text: copy.validate,
      style: {
        fill: '#EFF6FF',
        stroke: '#3B82F6',
        textColor: '#1E3A8A',
        strokeWidth: 1.5,
        lineStyle: 'solid',
        textAlign: 'center',
      },
      parentId: 'demo-frame-1',
      groupId: null,
      zIndex: 11,
    },
    {
      id: 'demo-decision',
      type: 'decision',
      x: 242,
      y: 140,
      width: 156,
      height: 96,
      text: copy.decision,
      style: {
        fill: '#FEFCE8',
        stroke: '#CA8A04',
        textColor: '#713F12',
        strokeWidth: 1.5,
        lineStyle: 'solid',
        textAlign: 'center',
      },
      parentId: 'demo-frame-1',
      groupId: null,
      zIndex: 12,
    },
    {
      id: 'demo-login',
      type: 'process',
      x: 36,
      y: 270,
      width: 160,
      height: 52,
      text: copy.login,
      style: {
        fill: '#F3F4F6',
        stroke: '#4B5563',
        textColor: '#1F2937',
        strokeWidth: 1.5,
        lineStyle: 'solid',
        textAlign: 'center',
      },
      parentId: 'demo-frame-1',
      groupId: null,
      zIndex: 13,
    },
    {
      id: 'demo-sms',
      type: 'process',
      x: 444,
      y: 270,
      width: 160,
      height: 52,
      text: copy.sms,
      style: {
        fill: '#FFFFFF',
        stroke: '#1F2937',
        textColor: '#1F2937',
        strokeWidth: 1.5,
        lineStyle: 'solid',
        textAlign: 'center',
      },
      parentId: 'demo-frame-1',
      groupId: null,
      zIndex: 14,
    },
    {
      id: 'demo-end',
      type: 'startEnd',
      x: 560,
      y: 575,
      width: 148,
      height: 46,
      text: copy.end,
      style: {
        fill: '#F0FDF4',
        stroke: '#16A34A',
        textColor: '#14532D',
        strokeWidth: 1.5,
        lineStyle: 'solid',
        textAlign: 'center',
      },
      parentId: null,
      groupId: null,
      zIndex: 15,
    },
  ];

  const edges: FlowEdgeModel[] = [
    {
      id: 'demo-e1',
      source: 'demo-start',
      sourceHandle: 'bottom',
      target: 'demo-validate',
      targetHandle: 'top',
      routeType: 'smoothstep',
      lineStyle: 'solid',
      stroke: '#4B5563',
      strokeWidth: 1.5,
      startArrow: 'none',
      endArrow: 'arrowClosed',
      label: '',
    },
    {
      id: 'demo-e2',
      source: 'demo-validate',
      sourceHandle: 'bottom',
      target: 'demo-decision',
      targetHandle: 'top',
      routeType: 'smoothstep',
      lineStyle: 'solid',
      stroke: '#4B5563',
      strokeWidth: 1.5,
      startArrow: 'none',
      endArrow: 'arrowClosed',
      label: '',
    },
    {
      id: 'demo-e3',
      source: 'demo-decision',
      sourceHandle: 'left',
      target: 'demo-login',
      targetHandle: 'top',
      routeType: 'smoothstep',
      lineStyle: 'solid',
      stroke: '#4B5563',
      strokeWidth: 1.5,
      startArrow: 'none',
      endArrow: 'arrowClosed',
      label: copy.yes,
    },
    {
      id: 'demo-e4',
      source: 'demo-decision',
      sourceHandle: 'right',
      target: 'demo-sms',
      targetHandle: 'top',
      routeType: 'smoothstep',
      lineStyle: 'solid',
      stroke: '#4B5563',
      strokeWidth: 1.5,
      startArrow: 'none',
      endArrow: 'arrowClosed',
      label: copy.no,
    },
    {
      id: 'demo-e5',
      source: 'demo-sms',
      sourceHandle: 'bottom',
      target: 'demo-end',
      targetHandle: 'top',
      routeType: 'smoothstep',
      lineStyle: 'solid',
      stroke: '#4B5563',
      strokeWidth: 1.5,
      startArrow: 'none',
      endArrow: 'arrowClosed',
      label: '',
    },
  ];

  const ydoc = new Y.Doc();
  applyDiagramToYDoc(ydoc, nodes, edges);
  const crdtState = Buffer.from(Y.encodeStateAsUpdate(ydoc));
  const thumbnailSvg = buildThumbnailSvgFromYDoc(ydoc);
  return { crdtState, thumbnailSvg };
}
