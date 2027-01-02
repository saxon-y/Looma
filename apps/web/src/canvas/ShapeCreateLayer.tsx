import React, { useCallback, useRef, useState } from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  NODE_DEFAULTS,
  getDiagramTypeSpec,
  getNodeKindSpec,
  isPlaceableTool,
  localizedNodeDefaultText,
  type FlowNodeType,
} from '@looma/shared';
import { currentLocale } from '../i18n';
import type { YjsDocumentApi } from '../collab/useYjsDocument';
import { styleForNewNode } from '../lib/currentStyle';
import { useEditorStore } from '../stores/useEditorStore';
import { cssFill } from './shapePaint';

const DRAG_THRESHOLD = 10;

interface ShapeCreateLayerProps {
  yjs: YjsDocumentApi;
  canEdit: boolean;
}

interface DraftRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function minSize(type: FlowNodeType): { width: number; height: number } {
  const spec = getNodeKindSpec(type);
  return { width: spec.defaults.minWidth, height: spec.defaults.minHeight };
}

function snapValue(value: number, enabled: boolean): number {
  return enabled ? Math.round(value / 10) * 10 : value;
}

function rectFromDrag(
  origin: { x: number; y: number },
  current: { x: number; y: number },
  type: FlowNodeType,
  shiftKey: boolean,
  snap: boolean,
): DraftRect {
  let x2 = snapValue(current.x, snap);
  let y2 = snapValue(current.y, snap);
  const x1 = snapValue(origin.x, snap);
  const y1 = snapValue(origin.y, snap);
  let width = Math.abs(x2 - x1);
  let height = Math.abs(y2 - y1);
  if (shiftKey) {
    const def = NODE_DEFAULTS[type];
    const ratio = def.width / Math.max(1, def.height);
    if (width / Math.max(height, 1) > ratio) {
      height = width / ratio;
    } else {
      width = height * ratio;
    }
    x2 = x1 + Math.sign(current.x - origin.x || 1) * width;
    y2 = y1 + Math.sign(current.y - origin.y || 1) * height;
  }
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.max(1, Math.abs(x2 - x1)),
    height: Math.max(1, Math.abs(y2 - y1)),
  };
}

export function ShapeCreateLayer({ yjs, canEdit }: ShapeCreateLayerProps) {
  const reactFlow = useReactFlow();
  const activeTool = useEditorStore((s) => s.activeTool);
  const snapToGrid = useEditorStore((s) => s.snapToGrid);
  const currentNodeStyle = useEditorStore((s) => s.currentNodeStyle);
  const diagramType = useEditorStore((s) => s.diagramType);
  const placing =
    isPlaceableTool(activeTool) &&
    getDiagramTypeSpec(diagramType).allowedNodeKinds.includes(activeTool as FlowNodeType);
  const originRef = useRef<{ x: number; y: number; screenX: number; screenY: number } | null>(null);
  const [draft, setDraft] = useState<DraftRect | null>(null);

  const toFlow = useCallback(
    (e: React.PointerEvent) => reactFlow.screenToFlowPosition({ x: e.clientX, y: e.clientY }),
    [reactFlow],
  );

  if (!placing || !canEdit) return null;

  const type = activeTool as FlowNodeType;
  const previewStyle = styleForNewNode(type, currentNodeStyle);

  return (
    <div
      className="absolute inset-0 z-30"
      style={{ cursor: 'crosshair' }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        try {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
        } catch {
          // Some environments reject capture; drawing should still continue.
        }
        const p = toFlow(e);
        originRef.current = { x: p.x, y: p.y, screenX: e.clientX, screenY: e.clientY };
        setDraft({ x: p.x, y: p.y, width: 1, height: 1 });
      }}
      onPointerMove={(e) => {
        if (!originRef.current) return;
        const p = toFlow(e);
        setDraft(rectFromDrag(originRef.current, p, type, e.shiftKey, snapToGrid));
      }}
      onPointerUp={(e) => {
        const origin = originRef.current;
        originRef.current = null;
        setDraft(null);
        if (!origin) return;
        const dragged =
          Math.hypot(e.clientX - origin.screenX, e.clientY - origin.screenY) >= DRAG_THRESHOLD;
        const def = NODE_DEFAULTS[type];
        let box: DraftRect;
        if (!dragged) {
          const cx = snapValue(origin.x, snapToGrid);
          const cy = snapValue(origin.y, snapToGrid);
          box = {
            x: cx - def.width / 2,
            y: cy - def.height / 2,
            width: def.width,
            height: def.height,
          };
        } else {
          const p = toFlow(e);
          box = rectFromDrag(origin, p, type, e.shiftKey, snapToGrid);
          const min = minSize(type);
          if (box.width < min.width) {
            if (p.x < origin.x) box.x -= min.width - box.width;
            box.width = min.width;
          }
          if (box.height < min.height) {
            if (p.y < origin.y) box.y -= min.height - box.height;
            box.height = min.height;
          }
        }
        const created = yjs.insertNode({
          type,
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          text: localizedNodeDefaultText(currentLocale(), type),
          style: previewStyle,
          parentId: null,
          groupId: null,
        });
        const store = useEditorStore.getState();
        if (created) {
          store.setSelection([created], []);
          store.setEditingNodeId(created);
        }
        store.setActiveTool('select');
      }}
    >
      {draft && <ShapePreview type={type} draft={draft} style={previewStyle} />}
    </div>
  );
}

function ShapePreview({
  type,
  draft,
  style,
}: {
  type: FlowNodeType;
  draft: DraftRect;
  style: ReturnType<typeof styleForNewNode>;
}) {
  const reactFlow = useReactFlow();
  const vp = reactFlow.getViewport();
  const left = draft.x * vp.zoom + vp.x;
  const top = draft.y * vp.zoom + vp.y;
  const width = Math.max(1, draft.width * vp.zoom);
  const height = Math.max(1, draft.height * vp.zoom);
  const fill = cssFill(style);
  const border = `${style.strokeWidth}px ${style.lineStyle} ${style.stroke}`;

  const render = getNodeKindSpec(type).render;
  let body: React.ReactNode = (
    <div className="w-full h-full rounded-[7px]" style={{ background: fill, border }} />
  );
  if (render === 'capsule' || render === 'bpmnEvent' || render === 'bpmnEnd') {
    body = <div className="w-full h-full rounded-full" style={{ background: fill, border }} />;
  } else if (render === 'ellipse') {
    body = <div className="w-full h-full" style={{ background: fill, border, borderRadius: '50%' }} />;
  } else if (render === 'diamond' || render === 'bpmnGateway' || render === 'bpmnParallel' || render === 'ganttMilestone') {
    body = (
      <svg className="w-full h-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
        <polygon
          points="50,1 99,50 50,99 1,50"
          fill={style.fill}
          stroke={style.stroke}
          strokeWidth={style.strokeWidth}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  } else if (type === 'io') {
    body = (
      <svg className="w-full h-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
        <polygon
          points="12,1 99,1 88,99 1,99"
          fill={style.fill}
          stroke={style.stroke}
          strokeWidth={style.strokeWidth}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  } else if (render === 'frame' || render === 'pool' || render === 'lane' || render === 'ganttAxis') {
    body = (
      <div
        className="w-full h-full rounded-[10px]"
        style={{
          background: fill,
          border: `${style.strokeWidth}px ${render === 'frame' ? 'dashed' : 'solid'} ${style.stroke}`,
        }}
      />
    );
  } else if (type === 'text') {
    body = <div className="w-full h-full rounded-[5px] border border-dashed border-[#2563EB]" />;
  } else if (type === 'sticky') {
    body = (
      <div
        className="w-full h-full rounded-[4px]"
        style={{ background: fill, border }}
      />
    );
  } else if (type === 'subprocess') {
    body = (
      <div className="w-full h-full rounded-[7px] relative" style={{ background: fill, border }}>
        <div className="absolute top-0 bottom-0 left-[11px]" style={{ width: style.strokeWidth, background: style.stroke }} />
        <div className="absolute top-0 bottom-0 right-[11px]" style={{ width: style.strokeWidth, background: style.stroke }} />
      </div>
    );
  }

  return (
    <div
      className="pointer-events-none absolute"
      style={{ left, top, width, height, opacity: style.opacity ?? 1 }}
    >
      {body}
    </div>
  );
}
