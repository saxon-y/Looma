import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HocuspocusProvider } from '@hocuspocus/provider';
import { nanoid } from 'nanoid';
import { IndexeddbPersistence } from 'y-indexeddb';
import * as Y from 'yjs';
import {
  hasMinRole,
  NODE_DEFAULTS,
  type Actor,
  type EffectiveRole,
  type FlowEdgeModel,
  type FlowNodeModel,
  type FlowNodeStyle,
  type FlowNodeType,
  type HandlePosition,
  type RoomStatelessEvent,
  localizedNodeDefaultText,
  systemString,
} from '@looma/shared';
import i18n, { currentLocale } from '../i18n';
import { useCommentStore } from '../stores/useCommentStore';
import { useEditorStore, type OnlinePeer } from '../stores/useEditorStore';

const LOCAL_ORIGIN = 'looma-local-edit';
const DRAG_LIVE_ORIGIN = 'looma-drag-live';

function applyTextDiff(yText: Y.Text, nextValue: string): void {
  const prev = yText.toString();
  if (prev === nextValue) return;

  let start = 0;
  const minLen = Math.min(prev.length, nextValue.length);
  while (start < minLen && prev[start] === nextValue[start]) {
    start += 1;
  }

  let prevEnd = prev.length;
  let nextEnd = nextValue.length;
  while (
    prevEnd > start &&
    nextEnd > start &&
    prev[prevEnd - 1] === nextValue[nextEnd - 1]
  ) {
    prevEnd -= 1;
    nextEnd -= 1;
  }

  const deleteCount = prevEnd - start;
  const insertText = nextValue.slice(start, nextEnd);
  if (deleteCount > 0) yText.delete(start, deleteCount);
  if (insertText.length > 0) yText.insert(start, insertText);
}

function readNodesAndEdges(ydoc: Y.Doc): {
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
    const getS = <T>(k: string, fb: T): T =>
      styleMap instanceof Y.Map && styleMap.get(k) !== undefined
        ? (styleMap.get(k) as T)
        : fb;
    const rawText = nMap.get('text');
    const text =
      rawText instanceof Y.Text
        ? rawText.toString()
        : typeof rawText === 'string'
          ? rawText
          : '';

    nodes.push({
      id: String(nMap.get('id') ?? id),
      type,
      x: Number(nMap.get('x') ?? 0),
      y: Number(nMap.get('y') ?? 0),
      width: Number(nMap.get('width') ?? def.width),
      height: Number(nMap.get('height') ?? def.height),
      text,
      style: {
        fill: getS('fill', def.fill),
        stroke: getS('stroke', def.stroke),
        textColor: getS('textColor', def.textColor),
        strokeWidth: getS<1 | 1.5 | 2>('strokeWidth', 1.5),
        lineStyle: getS('lineStyle', def.lineStyle),
        textAlign: getS('textAlign', type === 'frame' ? 'left' : 'center'),
      },
      parentId: (nMap.get('parentId') as string | null) ?? null,
      groupId: (nMap.get('groupId') as string | null) ?? null,
      zIndex: Number(nMap.get('zIndex') ?? (type === 'frame' ? 0 : 10)),
    });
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
    edges.push({
      id: String(eMap.get('id') ?? id),
      source: String(eMap.get('source') ?? ''),
      sourceHandle: (eMap.get('sourceHandle') as HandlePosition) ?? 'bottom',
      target: String(eMap.get('target') ?? ''),
      targetHandle: (eMap.get('targetHandle') as HandlePosition) ?? 'top',
      routeType: (eMap.get('routeType') as FlowEdgeModel['routeType']) ?? 'smoothstep',
      lineStyle: (eMap.get('lineStyle') as FlowEdgeModel['lineStyle']) ?? 'solid',
      stroke: String(eMap.get('stroke') ?? '#4B5563'),
      strokeWidth: (eMap.get('strokeWidth') as 1 | 1.5 | 2) ?? 1.5,
      startArrow: (eMap.get('startArrow') as FlowEdgeModel['startArrow']) ?? 'none',
      endArrow: (eMap.get('endArrow') as FlowEdgeModel['endArrow']) ?? 'arrowClosed',
      label,
    });
  });

  return { nodes, edges };
}

function writeSingleNode(yNodes: Y.Map<Y.Map<unknown>>, node: FlowNodeModel): void {
  const nMap = new Y.Map<unknown>();
  nMap.set('id', node.id);
  nMap.set('type', node.type);
  nMap.set('x', node.x);
  nMap.set('y', node.y);
  nMap.set('width', node.width);
  nMap.set('height', node.height);
  nMap.set('parentId', node.parentId);
  nMap.set('groupId', node.groupId);
  nMap.set('zIndex', node.zIndex);

  const yText = new Y.Text();
  if (node.text) yText.insert(0, node.text);
  nMap.set('text', yText);

  const styleMap = new Y.Map<unknown>();
  styleMap.set('fill', node.style.fill);
  styleMap.set('stroke', node.style.stroke);
  styleMap.set('textColor', node.style.textColor);
  styleMap.set('strokeWidth', node.style.strokeWidth);
  styleMap.set('lineStyle', node.style.lineStyle);
  styleMap.set('textAlign', node.style.textAlign);
  nMap.set('style', styleMap);

  yNodes.set(node.id, nMap);
}

function writeSingleEdge(yEdges: Y.Map<Y.Map<unknown>>, edge: FlowEdgeModel): void {
  const eMap = new Y.Map<unknown>();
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

  const yLabel = new Y.Text();
  if (edge.label) yLabel.insert(0, edge.label);
  eMap.set('label', yLabel);

  yEdges.set(edge.id, eMap);
}

function oppositeHandle(h: HandlePosition): HandlePosition {
  if (h === 'top') return 'bottom';
  if (h === 'bottom') return 'top';
  if (h === 'left') return 'right';
  return 'left';
}

export interface YjsDocumentApi {
  nodes: FlowNodeModel[];
  edges: FlowEdgeModel[];
  addNode: (type: FlowNodeType, x: number, y: number, parentId?: string | null) => string | null;
  quickExtendNode: (sourceId: string, dir: HandlePosition) => string | null;
  updateNodeLivePositions: (updates: Array<{ id: string; x: number; y: number }>) => void;
  commitNodeDragPositions: (
    initialMap: Map<string, { x: number; y: number }>,
    finalMap: Map<string, { x: number; y: number }>,
  ) => void;
  updateNodeDimensions: (
    nodeId: string,
    width: number,
    height: number,
    x?: number,
    y?: number,
  ) => void;
  updateNodeText: (nodeId: string, text: string) => void;
  updateNodesStyle: (nodeIds: string[], patch: Partial<FlowNodeStyle>) => void;
  addEdge: (input: {
    source: string;
    sourceHandle: HandlePosition;
    target: string;
    targetHandle: HandlePosition;
  }) => string | null;
  updateEdgeLabel: (edgeId: string, label: string) => void;
  updateEdgesProps: (
    edgeIds: string[],
    patch: Partial<Omit<FlowEdgeModel, 'id' | 'source' | 'target' | 'label'>>,
  ) => void;
  deleteSelection: (nodeIds: string[], edgeIds: string[]) => void;
  duplicateNodes: (nodeIds: string[]) => string[];
  alignNodes: (
    nodeIds: string[],
    mode: 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom',
  ) => void;
  distributeNodes: (nodeIds: string[], axis: 'horizontal' | 'vertical') => void;
  reorderLayer: (nodeIds: string[], dir: 'front' | 'back') => void;
  toggleGroupNodes: (nodeIds: string[]) => void;
  attachNodeToFrame: (
    nodeId: string,
    frameId: string | null,
    nextX: number,
    nextY: number,
  ) => void;
  importDiagram: (
    nodes: FlowNodeModel[],
    edges: FlowEdgeModel[],
    options?: { mode?: 'append' | 'replace' },
  ) => void;
  undo: () => void;
  redo: () => void;
  broadcastCursor: (x: number, y: number) => void;
  broadcastSelection: (nodeIds: string[]) => void;
  broadcastViewport: (vp: { x: number; y: number; zoom: number }) => void;
}

export function useYjsDocument(params: {
  docId: string;
  shareToken: string | null;
  actor: Actor | null;
  guestToken: string | null;
  role: EffectiveRole;
  enabled: boolean;
}): YjsDocumentApi {
  const { docId, shareToken, actor, guestToken, role, enabled } = params;
  const [diagram, setDiagram] = useState<{
    nodes: FlowNodeModel[];
    edges: FlowEdgeModel[];
  }>({ nodes: [], edges: [] });

  const ydocRef = useRef<Y.Doc | null>(null);
  const providerRef = useRef<HocuspocusProvider | null>(null);
  const undoRef = useRef<Y.UndoManager | null>(null);
  const roleRef = useRef<EffectiveRole>(role);
  roleRef.current = role;

  const lastCursorSentRef = useRef(0);
  const lastViewportSentRef = useRef(0);

  const canEdit = useCallback(() => hasMinRole(roleRef.current, 'editor'), []);

  useEffect(() => {
    if (!enabled || !docId) return;

    const ydoc = new Y.Doc();
    ydocRef.current = ydoc;

    const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
    const yEdges = ydoc.getMap<Y.Map<unknown>>('edges');

    const syncFromDoc = () => {
      const next = readNodesAndEdges(ydoc);
      setDiagram(next);
      // Clear active inline editor if remote collaborator deleted that node
      const editingId = useEditorStore.getState().editingNodeId;
      if (editingId && !next.nodes.some((n) => n.id === editingId)) {
        useEditorStore.getState().setEditingNodeId(null);
      }
    };

    yNodes.observeDeep(syncFromDoc);
    yEdges.observeDeep(syncFromDoc);

    const undoManager = new Y.UndoManager([yNodes, yEdges], {
      trackedOrigins: new Set([LOCAL_ORIGIN]),
      captureTimeout: 400,
    });
    undoRef.current = undoManager;

    const refreshUndoState = () => {
      useEditorStore
        .getState()
        .setUndoState(undoManager.canUndo(), undoManager.canRedo());
    };
    undoManager.on('stack-item-added', refreshUndoState);
    undoManager.on('stack-item-popped', refreshUndoState);
    undoManager.on('stack-item-updated', refreshUndoState);

    // Offline IndexedDB persistence
    const idb = new IndexeddbPersistence(`looma-doc-${docId}`, ydoc);
    idb.on('synced', syncFromDoc);

    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProto}//${window.location.host}/ws`;

    const tokenPayload = JSON.stringify({
      authToken: guestToken || undefined,
      shareToken: shareToken || null,
    });

    const provider = new HocuspocusProvider({
      url: wsUrl,
      name: docId,
      document: ydoc,
      token: tokenPayload,
      onStatus({ status }) {
        if (status === 'disconnected') {
          useEditorStore.getState().setSyncStatus('offline');
        } else if (status === 'connecting') {
          useEditorStore.getState().setSyncStatus('syncing');
        }
      },
      onSynced({ state }) {
        if (state) {
          useEditorStore.getState().setSyncStatus('synced', false);
          syncFromDoc();
        }
      },
      onStateless({ payload }) {
        try {
          const event = JSON.parse(payload) as RoomStatelessEvent;
          if (event.type.startsWith('comment.')) {
            useCommentStore.getState().applyRoomEvent(event);
          } else if (event.type === 'document.renamed') {
            useEditorStore.getState().setDocTitle(event.title);
          } else if (event.type === 'permission.changed') {
            useEditorStore.getState().setMyRole(event.role);
            useEditorStore.getState().setEditingNodeId(null);
            useEditorStore
              .getState()
              .setPermissionNotice(
                i18n.t('editor.permissionChanged', {
                  role:
                    event.role === 'viewer'
                      ? i18n.t('roles.viewer')
                      : event.role === 'commenter'
                        ? i18n.t('roles.commenter')
                        : i18n.t('roles.editor'),
                }),
              );
          } else if (event.type === 'permission.revoked') {
            useEditorStore.getState().setMyRole('none');
            useEditorStore
              .getState()
              .setPermissionNotice(i18n.t('editor.permissionRevoked'));
          }
        } catch {
          // ignore malformed stateless payload
        }
      },
    });
    providerRef.current = provider;

    // Mark syncing/unsynced when local updates happen
    const onUpdate = (_u: Uint8Array, origin: unknown) => {
      if (origin === LOCAL_ORIGIN || origin === DRAG_LIVE_ORIGIN) {
        const st = useEditorStore.getState().syncStatus;
        if (st === 'offline') {
          useEditorStore.getState().setSyncStatus('offline', true);
        } else {
          useEditorStore.getState().setSyncStatus('syncing', true);
          setTimeout(() => {
            if (provider.isSynced) {
              useEditorStore.getState().setSyncStatus('synced', false);
            }
          }, 250);
        }
      }
    };
    ydoc.on('update', onUpdate);

    // Presence / Awareness sync
    const awareness = provider.awareness;
    if (awareness) {
      awareness.setLocalStateField('user', {
        actorId: actor?.id ?? `anon:${ydoc.clientID}`,
        name: actor?.name ?? systemString(currentLocale(), 'guest'),
        color: actor?.color ?? '#64748B',
        role: roleRef.current,
      });

      const handleAwareness = () => {
        const states = awareness.getStates();
        const peers: OnlinePeer[] = [];
        states.forEach((st, clientId) => {
          if (clientId === ydoc.clientID) return;
          const u = st.user as OnlinePeer | undefined;
          if (!u?.name) return;
          peers.push({
            clientId,
            actorId: u.actorId || String(clientId),
            name: u.name,
            color: u.color || '#64748B',
            role: (u.role as EffectiveRole) || 'viewer',
            cursor: (st.cursor as OnlinePeer['cursor']) ?? null,
            selectedNodeIds: Array.isArray(st.selectedNodeIds)
              ? (st.selectedNodeIds as string[])
              : [],
            viewport: (st.viewport as OnlinePeer['viewport']) ?? null,
          });
        });
        useEditorStore.getState().setPeers(peers);
      };

      awareness.on('change', handleAwareness);
      handleAwareness();
    }

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const s = useEditorStore.getState();
      if (s.syncStatus === 'offline' && s.hasUnsyncedChanges) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      ydoc.off('update', onUpdate);
      undoManager.destroy();
      provider.destroy();
      idb.destroy();
      ydoc.destroy();
      ydocRef.current = null;
      providerRef.current = null;
      undoRef.current = null;
    };
  }, [docId, shareToken, guestToken, enabled, actor?.id, actor?.name, actor?.color]);

  // Keep awareness role field fresh
  useEffect(() => {
    const awareness = providerRef.current?.awareness;
    if (!awareness || !actor) return;
    awareness.setLocalStateField('user', {
      actorId: actor.id,
      name: actor.name,
      color: actor.color,
      role,
    });
  }, [actor, role]);

  const addNode = useCallback(
    (
      type: FlowNodeType,
      x: number,
      y: number,
      parentId: string | null = null,
    ): string | null => {
      if (!canEdit() || !ydocRef.current) return null;
      const ydoc = ydocRef.current;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      const def = NODE_DEFAULTS[type];
      const id = `n_${nanoid(8)}`;

      let maxZ = type === 'frame' ? 0 : 10;
      yNodes.forEach((m) => {
        const z = Number(m.get('zIndex') ?? 10);
        if (type !== 'frame' && z >= maxZ) maxZ = z + 1;
      });

      const node: FlowNodeModel = {
        id,
        type,
        x: Math.round(x),
        y: Math.round(y),
        width: def.width,
        height: def.height,
        text: localizedNodeDefaultText(currentLocale(), type),
        style: {
          fill: def.fill,
          stroke: def.stroke,
          textColor: def.textColor,
          strokeWidth: 1.5,
          lineStyle: def.lineStyle,
          textAlign: type === 'frame' ? 'left' : 'center',
        },
        parentId,
        groupId: null,
        zIndex: type === 'frame' ? 0 : maxZ,
      };

      ydoc.transact(() => {
        writeSingleNode(yNodes, node);
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
      return id;
    },
    [canEdit],
  );

  const quickExtendNode = useCallback(
    (sourceId: string, dir: HandlePosition): string | null => {
      if (!canEdit() || !ydocRef.current) return null;
      const ydoc = ydocRef.current;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      const yEdges = ydoc.getMap<Y.Map<unknown>>('edges');
      const src = yNodes.get(sourceId);
      if (!(src instanceof Y.Map)) return null;

      const sx = Number(src.get('x') ?? 0);
      const sy = Number(src.get('y') ?? 0);
      const sw = Number(src.get('width') ?? 168);
      const sh = Number(src.get('height') ?? 54);
      const parentId = (src.get('parentId') as string | null) ?? null;

      const def = NODE_DEFAULTS.process;
      const gap = 80;
      let nx = sx;
      let ny = sy;
      if (dir === 'right') {
        nx = sx + sw + gap;
        ny = sy + (sh - def.height) / 2;
      } else if (dir === 'left') {
        nx = sx - def.width - gap;
        ny = sy + (sh - def.height) / 2;
      } else if (dir === 'bottom') {
        nx = sx + (sw - def.width) / 2;
        ny = sy + sh + gap;
      } else {
        nx = sx + (sw - def.width) / 2;
        ny = sy - def.height - gap;
      }

      const newId = `n_${nanoid(8)}`;
      const edgeId = `e_${nanoid(8)}`;
      let maxZ = 10;
      yNodes.forEach((m) => {
        const z = Number(m.get('zIndex') ?? 10);
        if (z >= maxZ) maxZ = z + 1;
      });

      ydoc.transact(() => {
        writeSingleNode(yNodes, {
          id: newId,
          type: 'process',
          x: Math.round(nx),
          y: Math.round(ny),
          width: def.width,
          height: def.height,
          text: i18n.t('nodes.nextStep'),
          style: {
            fill: def.fill,
            stroke: def.stroke,
            textColor: def.textColor,
            strokeWidth: 1.5,
            lineStyle: 'solid',
            textAlign: 'center',
          },
          parentId,
          groupId: null,
          zIndex: maxZ,
        });
        writeSingleEdge(yEdges, {
          id: edgeId,
          source: sourceId,
          sourceHandle: dir,
          target: newId,
          targetHandle: oppositeHandle(dir),
          routeType: 'smoothstep',
          lineStyle: 'solid',
          stroke: '#4B5563',
          strokeWidth: 1.5,
          startArrow: 'none',
          endArrow: 'arrowClosed',
          label: '',
        });
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
      return newId;
    },
    [canEdit],
  );

  const updateNodeLivePositions = useCallback(
    (updates: Array<{ id: string; x: number; y: number }>) => {
      if (!canEdit() || !ydocRef.current || updates.length === 0) return;
      const ydoc = ydocRef.current;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      ydoc.transact(() => {
        for (const u of updates) {
          const nMap = yNodes.get(u.id);
          if (nMap instanceof Y.Map) {
            nMap.set('x', Math.round(u.x));
            nMap.set('y', Math.round(u.y));
          }
        }
      }, DRAG_LIVE_ORIGIN);
    },
    [canEdit],
  );

  const commitNodeDragPositions = useCallback(
    (
      initialMap: Map<string, { x: number; y: number }>,
      finalMap: Map<string, { x: number; y: number }>,
    ) => {
      if (!canEdit() || !ydocRef.current) return;
      const ydoc = ydocRef.current;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');

      let moved = false;
      for (const [id, init] of initialMap) {
        const fin = finalMap.get(id);
        if (
          fin &&
          (Math.abs(fin.x - init.x) >= 1 || Math.abs(fin.y - init.y) >= 1)
        ) {
          moved = true;
          break;
        }
      }
      if (!moved) return;

      // Reset to initial position outside tracked origin, then apply final in LOCAL_ORIGIN
      // so a single Ctrl+Z reverts the entire drag cleanly
      ydoc.transact(() => {
        for (const [id, init] of initialMap) {
          const nMap = yNodes.get(id);
          if (nMap instanceof Y.Map) {
            nMap.set('x', Math.round(init.x));
            nMap.set('y', Math.round(init.y));
          }
        }
      }, DRAG_LIVE_ORIGIN);

      ydoc.transact(() => {
        for (const [id, fin] of finalMap) {
          const nMap = yNodes.get(id);
          if (nMap instanceof Y.Map) {
            nMap.set('x', Math.round(fin.x));
            nMap.set('y', Math.round(fin.y));
          }
        }
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
    },
    [canEdit],
  );

  const updateNodeDimensions = useCallback(
    (nodeId: string, width: number, height: number, x?: number, y?: number) => {
      if (!canEdit() || !ydocRef.current) return;
      const ydoc = ydocRef.current;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      const nMap = yNodes.get(nodeId);
      if (!(nMap instanceof Y.Map)) return;
      ydoc.transact(() => {
        nMap.set('width', Math.max(60, Math.round(width)));
        nMap.set('height', Math.max(32, Math.round(height)));
        if (x !== undefined) nMap.set('x', Math.round(x));
        if (y !== undefined) nMap.set('y', Math.round(y));
      }, LOCAL_ORIGIN);
    },
    [canEdit],
  );

  const updateNodeText = useCallback(
    (nodeId: string, text: string) => {
      if (!canEdit() || !ydocRef.current) return;
      const ydoc = ydocRef.current;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      const nMap = yNodes.get(nodeId);
      if (!(nMap instanceof Y.Map)) return;
      ydoc.transact(() => {
        let yText = nMap.get('text');
        if (!(yText instanceof Y.Text)) {
          yText = new Y.Text();
          nMap.set('text', yText);
        }
        applyTextDiff(yText as Y.Text, text);
      }, LOCAL_ORIGIN);
    },
    [canEdit],
  );

  const updateNodesStyle = useCallback(
    (nodeIds: string[], patch: Partial<FlowNodeStyle>) => {
      if (!canEdit() || !ydocRef.current || nodeIds.length === 0) return;
      const ydoc = ydocRef.current;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      ydoc.transact(() => {
        for (const id of nodeIds) {
          const nMap = yNodes.get(id);
          if (!(nMap instanceof Y.Map)) continue;
          let styleMap = nMap.get('style');
          if (!(styleMap instanceof Y.Map)) {
            styleMap = new Y.Map<unknown>();
            nMap.set('style', styleMap);
          }
          for (const [k, v] of Object.entries(patch)) {
            if (v !== undefined) (styleMap as Y.Map<unknown>).set(k, v);
          }
        }
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
    },
    [canEdit],
  );

  const addEdge = useCallback(
    (input: {
      source: string;
      sourceHandle: HandlePosition;
      target: string;
      targetHandle: HandlePosition;
    }): string | null => {
      if (!canEdit() || !ydocRef.current) return null;
      if (input.source === input.target) return null;
      const ydoc = ydocRef.current;
      const yEdges = ydoc.getMap<Y.Map<unknown>>('edges');
      const id = `e_${nanoid(8)}`;
      ydoc.transact(() => {
        writeSingleEdge(yEdges, {
          id,
          source: input.source,
          sourceHandle: input.sourceHandle,
          target: input.target,
          targetHandle: input.targetHandle,
          routeType: 'smoothstep',
          lineStyle: 'solid',
          stroke: '#4B5563',
          strokeWidth: 1.5,
          startArrow: 'none',
          endArrow: 'arrowClosed',
          label: '',
        });
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
      return id;
    },
    [canEdit],
  );

  const updateEdgeLabel = useCallback(
    (edgeId: string, label: string) => {
      if (!canEdit() || !ydocRef.current) return;
      const ydoc = ydocRef.current;
      const yEdges = ydoc.getMap<Y.Map<unknown>>('edges');
      const eMap = yEdges.get(edgeId);
      if (!(eMap instanceof Y.Map)) return;
      ydoc.transact(() => {
        let yLabel = eMap.get('label');
        if (!(yLabel instanceof Y.Text)) {
          yLabel = new Y.Text();
          eMap.set('label', yLabel);
        }
        applyTextDiff(yLabel as Y.Text, label);
      }, LOCAL_ORIGIN);
    },
    [canEdit],
  );

  const updateEdgesProps = useCallback(
    (
      edgeIds: string[],
      patch: Partial<Omit<FlowEdgeModel, 'id' | 'source' | 'target' | 'label'>>,
    ) => {
      if (!canEdit() || !ydocRef.current || edgeIds.length === 0) return;
      const ydoc = ydocRef.current;
      const yEdges = ydoc.getMap<Y.Map<unknown>>('edges');
      ydoc.transact(() => {
        for (const id of edgeIds) {
          const eMap = yEdges.get(id);
          if (!(eMap instanceof Y.Map)) continue;
          for (const [k, v] of Object.entries(patch)) {
            if (v !== undefined) eMap.set(k, v);
          }
        }
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
    },
    [canEdit],
  );

  const deleteSelection = useCallback(
    (nodeIds: string[], edgeIds: string[]) => {
      if (!canEdit() || !ydocRef.current) return;
      if (nodeIds.length === 0 && edgeIds.length === 0) return;
      const ydoc = ydocRef.current;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      const yEdges = ydoc.getMap<Y.Map<unknown>>('edges');
      const delNodes = new Set(nodeIds);
      const delEdges = new Set(edgeIds);

      ydoc.transact(() => {
        // Detach children of deleted frames, converting to absolute coordinates
        yNodes.forEach((nMap) => {
          const pId = nMap.get('parentId') as string | null;
          if (pId && delNodes.has(pId)) {
            const pMap = yNodes.get(pId);
            if (pMap instanceof Y.Map) {
              nMap.set('x', Number(nMap.get('x') ?? 0) + Number(pMap.get('x') ?? 0));
              nMap.set('y', Number(nMap.get('y') ?? 0) + Number(pMap.get('y') ?? 0));
            }
            nMap.set('parentId', null);
          }
        });

        // Cascade delete edges connected to deleted nodes
        yEdges.forEach((eMap, eid) => {
          const s = String(eMap.get('source') ?? '');
          const t = String(eMap.get('target') ?? '');
          if (delEdges.has(eid) || delNodes.has(s) || delNodes.has(t)) {
            yEdges.delete(eid);
          }
        });

        for (const nid of delNodes) {
          yNodes.delete(nid);
        }
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
    },
    [canEdit],
  );

  const duplicateNodes = useCallback(
    (nodeIds: string[]): string[] => {
      if (!canEdit() || !ydocRef.current || nodeIds.length === 0) return [];
      const ydoc = ydocRef.current;
      const { nodes, edges } = readNodesAndEdges(ydoc);
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      const yEdges = ydoc.getMap<Y.Map<unknown>>('edges');

      const srcSet = new Set(nodeIds);
      const idMap = new Map<string, string>();
      const createdIds: string[] = [];

      ydoc.transact(() => {
        for (const n of nodes) {
          if (!srcSet.has(n.id)) continue;
          const newId = `n_${nanoid(8)}`;
          idMap.set(n.id, newId);
          createdIds.push(newId);
          writeSingleNode(yNodes, {
            ...n,
            id: newId,
            x: n.x + 32,
            y: n.y + 32,
            parentId: n.parentId && srcSet.has(n.parentId) ? (idMap.get(n.parentId) ?? null) : n.parentId,
            groupId: null,
          });
        }
        for (const e of edges) {
          if (srcSet.has(e.source) && srcSet.has(e.target)) {
            writeSingleEdge(yEdges, {
              ...e,
              id: `e_${nanoid(8)}`,
              source: idMap.get(e.source)!,
              target: idMap.get(e.target)!,
            });
          }
        }
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
      return createdIds;
    },
    [canEdit],
  );

  const alignNodes = useCallback(
    (
      nodeIds: string[],
      mode: 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom',
    ) => {
      if (!canEdit() || !ydocRef.current || nodeIds.length < 2) return;
      const ydoc = ydocRef.current;
      const { nodes } = readNodesAndEdges(ydoc);
      const target = nodes.filter((n) => nodeIds.includes(n.id));
      if (target.length < 2) return;

      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      const minX = Math.min(...target.map((n) => n.x));
      const maxX = Math.max(...target.map((n) => n.x + n.width));
      const midX = (minX + maxX) / 2;
      const minY = Math.min(...target.map((n) => n.y));
      const maxY = Math.max(...target.map((n) => n.y + n.height));
      const midY = (minY + maxY) / 2;

      ydoc.transact(() => {
        for (const n of target) {
          const m = yNodes.get(n.id);
          if (!(m instanceof Y.Map)) continue;
          if (mode === 'left') m.set('x', Math.round(minX));
          if (mode === 'centerH') m.set('x', Math.round(midX - n.width / 2));
          if (mode === 'right') m.set('x', Math.round(maxX - n.width));
          if (mode === 'top') m.set('y', Math.round(minY));
          if (mode === 'centerV') m.set('y', Math.round(midY - n.height / 2));
          if (mode === 'bottom') m.set('y', Math.round(maxY - n.height));
        }
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
    },
    [canEdit],
  );

  const distributeNodes = useCallback(
    (nodeIds: string[], axis: 'horizontal' | 'vertical') => {
      if (!canEdit() || !ydocRef.current || nodeIds.length < 3) return;
      const ydoc = ydocRef.current;
      const { nodes } = readNodesAndEdges(ydoc);
      const target = nodes.filter((n) => nodeIds.includes(n.id));
      if (target.length < 3) return;

      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      ydoc.transact(() => {
        if (axis === 'horizontal') {
          target.sort((a, b) => a.x - b.x);
          const totalW = target.reduce((s, n) => s + n.width, 0);
          const span =
            target[target.length - 1].x +
            target[target.length - 1].width -
            target[0].x;
          const gap = (span - totalW) / (target.length - 1);
          let cursor = target[0].x;
          for (const n of target) {
            yNodes.get(n.id)?.set('x', Math.round(cursor));
            cursor += n.width + gap;
          }
        } else {
          target.sort((a, b) => a.y - b.y);
          const totalH = target.reduce((s, n) => s + n.height, 0);
          const span =
            target[target.length - 1].y +
            target[target.length - 1].height -
            target[0].y;
          const gap = (span - totalH) / (target.length - 1);
          let cursor = target[0].y;
          for (const n of target) {
            yNodes.get(n.id)?.set('y', Math.round(cursor));
            cursor += n.height + gap;
          }
        }
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
    },
    [canEdit],
  );

  const reorderLayer = useCallback(
    (nodeIds: string[], dir: 'front' | 'back') => {
      if (!canEdit() || !ydocRef.current || nodeIds.length === 0) return;
      const ydoc = ydocRef.current;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      let minZ = 10;
      let maxZ = 10;
      yNodes.forEach((m) => {
        const z = Number(m.get('zIndex') ?? 10);
        if (m.get('type') !== 'frame') {
          minZ = Math.min(minZ, z);
          maxZ = Math.max(maxZ, z);
        }
      });

      ydoc.transact(() => {
        for (const id of nodeIds) {
          const m = yNodes.get(id);
          if (!(m instanceof Y.Map)) continue;
          if (m.get('type') === 'frame') continue;
          m.set('zIndex', dir === 'front' ? maxZ + 1 : Math.max(1, minZ - 1));
        }
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
    },
    [canEdit],
  );

  const toggleGroupNodes = useCallback(
    (nodeIds: string[]) => {
      if (!canEdit() || !ydocRef.current || nodeIds.length < 2) return;
      const ydoc = ydocRef.current;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      const groupIds = new Set<string | null>();
      for (const id of nodeIds) {
        groupIds.add((yNodes.get(id)?.get('groupId') as string | null) ?? null);
      }
      const alreadySameGroup = groupIds.size === 1 && !groupIds.has(null);
      const nextGroup = alreadySameGroup ? null : `g_${nanoid(6)}`;
      ydoc.transact(() => {
        for (const id of nodeIds) {
          yNodes.get(id)?.set('groupId', nextGroup);
        }
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
    },
    [canEdit],
  );

  const attachNodeToFrame = useCallback(
    (nodeId: string, frameId: string | null, nextX: number, nextY: number) => {
      if (!canEdit() || !ydocRef.current) return;
      const ydoc = ydocRef.current;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      const m = yNodes.get(nodeId);
      if (!(m instanceof Y.Map)) return;
      ydoc.transact(() => {
        m.set('parentId', frameId);
        m.set('x', Math.round(nextX));
        m.set('y', Math.round(nextY));
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
    },
    [canEdit],
  );

  const importDiagram = useCallback(
    (
      nodes: FlowNodeModel[],
      edges: FlowEdgeModel[],
      options?: { mode?: 'append' | 'replace' },
    ) => {
      if (!canEdit() || !ydocRef.current) return;
      const ydoc = ydocRef.current;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      const yEdges = ydoc.getMap<Y.Map<unknown>>('edges');
      const mode = options?.mode ?? 'append';

      // When appending to a non-empty canvas, offset imported top-level nodes cleanly to the right
      let offsetX = 0;
      let offsetY = 0;
      if (mode === 'append' && yNodes.size > 0 && nodes.length > 0) {
        let existingMaxX = -Infinity;
        let existingMinY = Infinity;
        yNodes.forEach((m) => {
          if (!(m instanceof Y.Map)) return;
          if (m.get('parentId')) return;
          const x = Number(m.get('x') ?? 0);
          const y = Number(m.get('y') ?? 0);
          const w = Number(m.get('width') ?? 160);
          existingMaxX = Math.max(existingMaxX, x + w);
          existingMinY = Math.min(existingMinY, y);
        });
        let importMinX = Infinity;
        let importMinY = Infinity;
        for (const n of nodes) {
          if (n.parentId) continue;
          importMinX = Math.min(importMinX, n.x);
          importMinY = Math.min(importMinY, n.y);
        }
        if (Number.isFinite(existingMaxX) && Number.isFinite(importMinX)) {
          offsetX = Math.round((existingMaxX + 100 - importMinX) / 20) * 20;
          offsetY = Math.round((existingMinY - importMinY) / 20) * 20;
        }
      }

      const idMap = new Map<string, string>();
      for (const n of nodes) idMap.set(n.id, `n_${nanoid(8)}`);

      ydoc.transact(() => {
        if (mode === 'replace') {
          for (const key of Array.from(yEdges.keys())) yEdges.delete(key);
          for (const key of Array.from(yNodes.keys())) yNodes.delete(key);
        }

        // Insert frames first so parentId references are ready immediately
        const ordered = [
          ...nodes.filter((n) => n.type === 'frame'),
          ...nodes.filter((n) => n.type !== 'frame'),
        ];

        for (const n of ordered) {
          const nextParentId = n.parentId ? (idMap.get(n.parentId) ?? null) : null;
          writeSingleNode(yNodes, {
            ...n,
            id: idMap.get(n.id)!,
            x: nextParentId ? n.x : n.x + offsetX,
            y: nextParentId ? n.y : n.y + offsetY,
            parentId: nextParentId,
          });
        }
        for (const e of edges) {
          const s = idMap.get(e.source);
          const t = idMap.get(e.target);
          if (s && t) {
            writeSingleEdge(yEdges, {
              ...e,
              id: `e_${nanoid(8)}`,
              source: s,
              target: t,
            });
          }
        }
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
    },
    [canEdit],
  );

  const undo = useCallback(() => {
    if (!canEdit()) return;
    undoRef.current?.undo();
  }, [canEdit]);

  const redo = useCallback(() => {
    if (!canEdit()) return;
    undoRef.current?.redo();
  }, [canEdit]);

  const broadcastCursor = useCallback((x: number, y: number) => {
    const now = Date.now();
    if (now - lastCursorSentRef.current < 33) return;
    lastCursorSentRef.current = now;
    providerRef.current?.awareness?.setLocalStateField('cursor', {
      x: Math.round(x),
      y: Math.round(y),
      lastMovedAt: now,
    });
  }, []);

  const broadcastSelection = useCallback((nodeIds: string[]) => {
    providerRef.current?.awareness?.setLocalStateField('selectedNodeIds', nodeIds);
  }, []);

  const broadcastViewport = useCallback(
    (vp: { x: number; y: number; zoom: number }) => {
      const now = Date.now();
      if (now - lastViewportSentRef.current < 100) return;
      lastViewportSentRef.current = now;
      providerRef.current?.awareness?.setLocalStateField('viewport', vp);
    },
    [],
  );

  return useMemo(
    () => ({
      nodes: diagram.nodes,
      edges: diagram.edges,
      addNode,
      quickExtendNode,
      updateNodeLivePositions,
      commitNodeDragPositions,
      updateNodeDimensions,
      updateNodeText,
      updateNodesStyle,
      addEdge,
      updateEdgeLabel,
      updateEdgesProps,
      deleteSelection,
      duplicateNodes,
      alignNodes,
      distributeNodes,
      reorderLayer,
      toggleGroupNodes,
      attachNodeToFrame,
      importDiagram,
      undo,
      redo,
      broadcastCursor,
      broadcastSelection,
      broadcastViewport,
    }),
    [
      diagram.nodes,
      diagram.edges,
      addNode,
      quickExtendNode,
      updateNodeLivePositions,
      commitNodeDragPositions,
      updateNodeDimensions,
      updateNodeText,
      updateNodesStyle,
      addEdge,
      updateEdgeLabel,
      updateEdgesProps,
      deleteSelection,
      duplicateNodes,
      alignNodes,
      distributeNodes,
      reorderLayer,
      toggleGroupNodes,
      attachNodeToFrame,
      importDiagram,
      undo,
      redo,
      broadcastCursor,
      broadcastSelection,
      broadcastViewport,
    ],
  );
}
