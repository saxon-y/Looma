import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  boundsFromFreedraw,
  boundsFromPoints,
  freedrawSvgPath,
  type FlowEdgeModel,
  type FlowNodeModel,
  type Point2D,
} from '@looma/shared';
import type { YjsDocumentApi } from '../collab/useYjsDocument';
import { styleForNewNode } from '../lib/currentStyle';
import { useEditorStore } from '../stores/useEditorStore';
import { pointInPolygon } from './shapePaint';

interface CanvasToolsProps {
  yjs: YjsDocumentApi;
  canEdit: boolean;
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Low-lag jitter filter for mouse and trackpad samples. */
class OneEuroFilter1D {
  private prev: number | null = null;
  private prevTime: number | null = null;
  private deriv = 0;

  constructor(
    private minCutoff = 1.5,
    private beta = 0.04,
    private dCutoff = 1,
  ) {}

  reset() {
    this.prev = null;
    this.prevTime = null;
    this.deriv = 0;
  }

  filter(value: number, timeMs: number): number {
    if (this.prev === null || this.prevTime === null) {
      this.prev = value;
      this.prevTime = timeMs;
      return value;
    }
    const dt = Math.max(1 / 240, (timeMs - this.prevTime) / 1000);
    this.prevTime = timeMs;
    const alphaD = smoothingAlpha(this.dCutoff, dt);
    this.deriv = alphaD * ((value - this.prev) / dt) + (1 - alphaD) * this.deriv;
    const cutoff = this.minCutoff + this.beta * Math.abs(this.deriv);
    const alpha = smoothingAlpha(cutoff, dt);
    this.prev = alpha * value + (1 - alpha) * this.prev;
    return this.prev;
  }
}

function smoothingAlpha(cutoff: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

class StrokePointFilter {
  private x = new OneEuroFilter1D();
  private y = new OneEuroFilter1D();

  reset() {
    this.x.reset();
    this.y.reset();
  }

  filter(x: number, y: number, timeMs: number): { x: number; y: number } {
    return { x: this.x.filter(x, timeMs), y: this.y.filter(y, timeMs) };
  }
}

export function CanvasTools({ yjs, canEdit }: CanvasToolsProps) {
  const reactFlow = useReactFlow();
  const activeTool = useEditorStore((s) => s.activeTool);
  const currentFill = useEditorStore((s) => s.currentFill);
  const currentStroke = useEditorStore((s) => s.currentStroke);
  const currentStrokeWidth = useEditorStore((s) => s.currentNodeStyle.strokeWidth);
  const setSelection = useEditorStore((s) => s.setSelection);
  const drawing = ['freedraw', 'line', 'eraser', 'lasso', 'laser', 'bucket'].includes(activeTool);
  const pointsRef = useRef<Point2D[]>([]);
  const [preview, setPreview] = useState<Point2D[]>([]);
  const laserRef = useRef<Point2D[]>([]);
  const strokeFilterRef = useRef(new StrokePointFilter());
  const previewFrameRef = useRef<number | null>(null);

  const schedulePreview = useCallback(() => {
    if (previewFrameRef.current != null) return;
    previewFrameRef.current = requestAnimationFrame(() => {
      previewFrameRef.current = null;
      setPreview(pointsRef.current.slice());
    });
  }, []);

  useEffect(() => {
    return () => {
      if (previewFrameRef.current != null) cancelAnimationFrame(previewFrameRef.current);
    };
  }, []);

  const toFlow = useCallback(
    (e: React.PointerEvent) =>
      reactFlow.screenToFlowPosition({ x: e.clientX, y: e.clientY }),
    [reactFlow],
  );

  const appendFreedrawSample = useCallback(
    (clientX: number, clientY: number, timeMs: number, raw = false) => {
      const screen = raw
        ? { x: clientX, y: clientY }
        : strokeFilterRef.current.filter(clientX, clientY, timeMs);
      const point = reactFlow.screenToFlowPosition(screen);
      const last = pointsRef.current[pointsRef.current.length - 1];
      const minDistance = 0.35 / Math.max(reactFlow.getViewport().zoom, 0.2);
      if (last && Math.hypot(point.x - last.x, point.y - last.y) < minDistance) return;
      pointsRef.current.push(point);
    },
    [reactFlow],
  );

  const appendFreedrawEvent = useCallback(
    (event: React.PointerEvent, raw = false) => {
      const native = event.nativeEvent;
      const samples = raw ? [native] : native.getCoalescedEvents?.() ?? [native];
      const batch = samples.length > 0 ? samples : [native];
      for (const sample of batch) {
        appendFreedrawSample(sample.clientX, sample.clientY, sample.timeStamp || event.timeStamp, raw);
      }
      schedulePreview();
    },
    [appendFreedrawSample, schedulePreview],
  );

  const hitNode = (x: number, y: number, nodes: FlowNodeModel[]) => {
    for (let i = nodes.length - 1; i >= 0; i -= 1) {
      const n = nodes[i];
      if (x >= n.x && x <= n.x + n.width && y >= n.y && y <= n.y + n.height) return n;
    }
    return null;
  };

  const eraseAt = (x: number, y: number) => {
    const node = hitNode(x, y, yjs.nodes);
    if (node) {
      yjs.deleteSelection([node.id], []);
      return;
    }
    const edge = yjs.edges.find((e: FlowEdgeModel) => {
      const s = yjs.nodes.find((n) => n.id === e.source);
      const t = yjs.nodes.find((n) => n.id === e.target);
      if (!s || !t) return false;
      return distToSegment(x, y, s.x + s.width / 2, s.y + s.height / 2, t.x + t.width / 2, t.y + t.height / 2) < 10;
    });
    if (edge) yjs.deleteSelection([], [edge.id]);
  };

  if (!drawing) return null;

  return (
    <div
      className="absolute inset-0 z-30"
      style={{ cursor: activeTool === 'eraser' ? 'cell' : 'crosshair', touchAction: 'none' }}
      onPointerDown={(e) => {
        if (!canEdit && activeTool !== 'laser') return;
        try {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
        } catch {
          // Some environments reject capture; drawing should still continue.
        }
        const p = toFlow(e);
        pointsRef.current = [p];
        setPreview([p]);
        if (activeTool === 'freedraw') {
          strokeFilterRef.current.reset();
          strokeFilterRef.current.filter(e.clientX, e.clientY, e.timeStamp);
        }
        if (activeTool === 'eraser') eraseAt(p.x, p.y);
        if (activeTool === 'bucket') {
          const node = hitNode(p.x, p.y, yjs.nodes);
          if (node) yjs.updateNodesStyle([node.id], { fill: currentFill });
        }
        if (activeTool === 'laser') {
          laserRef.current = [p];
          yjs.broadcastLaser(laserRef.current);
        }
      }}
      onPointerMove={(e) => {
        if (activeTool === 'freedraw') {
          if (pointsRef.current.length === 0) return;
          appendFreedrawEvent(e);
          return;
        }
        const p = toFlow(e);
        if (activeTool === 'laser') {
          laserRef.current = [...laserRef.current.slice(-24), p];
          yjs.broadcastLaser(laserRef.current);
          setPreview(laserRef.current);
          return;
        }
        if (pointsRef.current.length === 0) return;
        if (activeTool === 'eraser') {
          eraseAt(p.x, p.y);
          return;
        }
        if (activeTool === 'line') {
          pointsRef.current = [pointsRef.current[0], p];
        } else {
          const last = pointsRef.current[pointsRef.current.length - 1];
          if (last && Math.hypot(p.x - last.x, p.y - last.y) < 0.75) return;
          pointsRef.current = [...pointsRef.current, p];
        }
        setPreview([...pointsRef.current]);
      }}
      onPointerUp={(e) => {
        if (activeTool === 'freedraw' && pointsRef.current.length > 0) {
          appendFreedrawSample(e.clientX, e.clientY, e.timeStamp, true);
        }
        if (previewFrameRef.current != null) {
          cancelAnimationFrame(previewFrameRef.current);
          previewFrameRef.current = null;
        }
        const pts = pointsRef.current;
        pointsRef.current = [];
        setPreview([]);
        if (activeTool === 'laser') {
          yjs.broadcastLaser(null);
          laserRef.current = [];
          return;
        }
        if (!canEdit) return;
        if (activeTool === 'lasso' && pts.length >= 3) {
          const ids = yjs.nodes
            .filter((n) => pointInPolygon(n.x + n.width / 2, n.y + n.height / 2, pts))
            .map((n) => n.id);
          setSelection(ids, []);
          useEditorStore.getState().setActiveTool('select');
          return;
        }
        if ((activeTool === 'freedraw' || activeTool === 'line') && pts.length >= 2) {
          const type = activeTool === 'line' ? 'line' : 'freedraw';
          const style = styleForNewNode(type, useEditorStore.getState().currentNodeStyle);
          const box =
            activeTool === 'freedraw'
              ? boundsFromFreedraw(pts, style.strokeWidth)
              : boundsFromPoints(pts, 10);
          const id = yjs.insertNode({
            type,
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
            text: '',
            style,
            parentId: null,
            groupId: null,
            points: box.local,
            arrowEnd: type === 'line',
          });
          if (id) setSelection([id], []);
          useEditorStore.getState().setActiveTool('select');
        }
      }}
    >
      {preview.length > 0 && (
        <svg className="pointer-events-none absolute inset-0 w-full h-full overflow-visible">
          <PreviewPath
            points={preview}
            tool={activeTool}
            stroke={currentStroke}
            strokeWidth={currentStrokeWidth}
          />
        </svg>
      )}
    </div>
  );
}

function PreviewPath({
  points,
  tool,
  stroke,
  strokeWidth,
}: {
  points: Point2D[];
  tool: string;
  stroke: string;
  strokeWidth: number;
}) {
  const reactFlow = useReactFlow();
  const vp = reactFlow.getViewport();
  const screenPoints = points.map((p) => ({
    x: p.x * vp.zoom + vp.x,
    y: p.y * vp.zoom + vp.y,
  }));

  if (tool === 'freedraw') {
    const d = freedrawSvgPath(screenPoints, strokeWidth * vp.zoom, 0, 0, false);
    return <path d={d} fill={stroke || '#2563EB'} stroke="none" />;
  }

  const d = screenPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');
  return (
    <path
      d={d}
      fill={tool === 'lasso' ? 'rgba(37,99,235,0.08)' : 'none'}
      stroke={tool === 'laser' ? '#EF4444' : '#2563EB'}
      strokeWidth={tool === 'laser' ? 3 : 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}
