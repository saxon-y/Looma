import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HocuspocusProvider } from '@hocuspocus/provider';
import { nanoid } from 'nanoid';
import { IndexeddbPersistence } from 'y-indexeddb';
import * as Y from 'yjs';
import {
  hasMinRole,
  normalizeFlowEdge,
  normalizeFlowNode,
  normalizeNodeStyle,
  type Actor,
  type EffectiveRole,
  type FlowEdgeModel,
  type FlowNodeModel,
  type FlowNodeStyle,
  type FlowNodeType,
  type HandlePosition,
  type Point2D,
  type RoomStatelessEvent,
  localizedNodeDefaultText,
  systemString,
  createNodeModel,
  createEdgeModel,
  getDiagramTypeSpec,
  getNodeKindSpec,
  layoutTreeDiagram,
  nextZIndex,
} from '@looma/shared';
import i18n, { currentLocale } from '../i18n';
import { styleForNewEdge, styleForNewNode } from '../lib/currentStyle';
import { useCommentStore } from '../stores/useCommentStore';
import { useEditorStore, type OnlinePeer } from '../stores/useEditorStore';

const LOCAL_ORIGIN = 'looma-local-edit';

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
    const kindSpec = getNodeKindSpec(type);
    const def = kindSpec.defaults;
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
            fill: getS('fill', def.fill),
            stroke: getS('stroke', def.stroke),
            textColor: getS('textColor', def.textColor),
            strokeWidth: getS<1 | 1.5 | 2>('strokeWidth', 1.5),
            lineStyle: getS('lineStyle', def.lineStyle),
            textAlign: getS('textAlign', def.textAlign),
            opacity: getS('opacity', 1),
            fontFamily: getS('fontFamily', 'sans'),
            fontSize: getS('fontSize', def.fontSize),
            fillStyle: getS('fillStyle', 'solid'),
            roughness: getS('roughness', 0),
          },
          type,
        ),
        parentId: (nMap.get('parentId') as string | null) ?? null,
        groupId: (nMap.get('groupId') as string | null) ?? null,
        zIndex: Number(nMap.get('zIndex') ?? def.zIndexBase),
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
        routeType: (eMap.get('routeType') as FlowEdgeModel['routeType']) ?? 'smoothstep',
        lineStyle: (eMap.get('lineStyle') as FlowEdgeModel['lineStyle']) ?? 'solid',
        stroke: String(eMap.get('stroke') ?? '#4B5563'),
        strokeWidth: (eMap.get('strokeWidth') as 1 | 1.5 | 2) ?? 1.5,
        startArrow: (eMap.get('startArrow') as FlowEdgeModel['startArrow']) ?? 'none',
        endArrow: (eMap.get('endArrow') as FlowEdgeModel['endArrow']) ?? 'arrowClosed',
        label,
        opacity: Number(eMap.get('opacity') ?? 1),
        roughness: (eMap.get('roughness') as FlowEdgeModel['roughness']) ?? 0,
      }),
    );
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
  nMap.set('hyperlink', node.hyperlink ?? null);
  nMap.set('points', node.points ?? null);
  nMap.set('imageSrc', node.imageSrc ?? null);
  nMap.set('crop', node.crop ?? null);
  nMap.set('embedUrl', node.embedUrl ?? null);
  nMap.set('arrowEnd', Boolean(node.arrowEnd));

  const yText = new Y.Text();
  if (node.text) yText.insert(0, node.text);
  nMap.set('text', yText);

  const style = normalizeNodeStyle(node.style, node.type);
  const styleMap = new Y.Map<unknown>();
  styleMap.set('fill', style.fill);
  styleMap.set('stroke', style.stroke);
  styleMap.set('textColor', style.textColor);
  styleMap.set('strokeWidth', style.strokeWidth);
  styleMap.set('lineStyle', style.lineStyle);
  styleMap.set('textAlign', style.textAlign);
  styleMap.set('opacity', style.opacity ?? 1);
  styleMap.set('fontFamily', style.fontFamily ?? 'sans');
  styleMap.set('fontSize', style.fontSize ?? 14);
  styleMap.set('fillStyle', style.fillStyle ?? 'solid');
  styleMap.set('roughness', style.roughness ?? 0);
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
  eMap.set('opacity', edge.opacity ?? 1);
  eMap.set('roughness', edge.roughness ?? 0);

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
  insertNode: (node: Omit<FlowNodeModel, 'id' | 'zIndex'> & { id?: string }) => string | null;
  insertLibraryItems: (
    nodes: FlowNodeModel[],
    edges: FlowEdgeModel[],
    originX: number,
    originY: number,
  ) => string[];
  updateNodeProps: (
    nodeId: string,
    patch: Partial<
      Pick<
        FlowNodeModel,
        | 'hyperlink'
        | 'points'
        | 'imageSrc'
        | 'crop'
        | 'embedUrl'
        | 'arrowEnd'
        | 'width'
        | 'height'
        | 'x'
        | 'y'
        | 'text'
      >
    >,
  ) => void;
  quickExtendNode: (sourceId: string, dir: HandlePosition) => string | null;
  insertTreeChild: (sourceId: string) => string | null;
  insertTreeSibling: (sourceId: string) => string | null;
  relayoutTree: () => void;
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
  broadcastLaser: (points: Point2D[] | null) => void;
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
      if (origin === LOCAL_ORIGIN) {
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
            laser: Array.isArray(st.laser) ? (st.laser as OnlinePeer['laser']) : null,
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
      const id = `n_${nanoid(8)}`;

      let maxZ = 10;
      yNodes.forEach((m) => {
        const z = Number(m.get('zIndex') ?? 10);
        if (z >= maxZ) maxZ = z + 1;
      });

      const node: FlowNodeModel = {
        ...createNodeModel({
          kind: type,
          locale: currentLocale(),
          x,
          y,
          parentId,
          currentStyle: useEditorStore.getState().currentNodeStyle,
        }),
        id,
        zIndex: nextZIndex(type, maxZ - 1),
      };

      ydoc.transact(() => {
        writeSingleNode(yNodes, node);
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
      return id;
    },
    [canEdit],
  );

  const insertNode = useCallback(
    (input: Omit<FlowNodeModel, 'id' | 'zIndex'> & { id?: string }): string | null => {
      if (!canEdit() || !ydocRef.current) return null;
      const ydoc = ydocRef.current;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      const id = input.id ?? `n_${nanoid(8)}`;
      let maxZ = 10;
      yNodes.forEach((m) => {
        const z = Number(m.get('zIndex') ?? 10);
        if (z >= maxZ) maxZ = z + 1;
      });
      const node: FlowNodeModel = {
        ...createNodeModel({
          kind: input.type,
          locale: currentLocale(),
          x: input.x,
          y: input.y,
          width: input.width,
          height: input.height,
          text: input.text,
          style: input.style,
          parentId: input.parentId ?? null,
          groupId: input.groupId ?? null,
          extras: {
            points: input.points,
            imageSrc: input.imageSrc,
            crop: input.crop,
            embedUrl: input.embedUrl,
            arrowEnd: input.arrowEnd,
            hyperlink: input.hyperlink,
          },
        }),
        id,
        zIndex: nextZIndex(input.type, maxZ - 1),
      };
      ydoc.transact(() => {
        writeSingleNode(yNodes, node);
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
      return id;
    },
    [canEdit],
  );

  const insertLibraryItems = useCallback(
    (
      nodes: FlowNodeModel[],
      edges: FlowEdgeModel[],
      originX: number,
      originY: number,
    ): string[] => {
      if (!canEdit() || !ydocRef.current || nodes.length === 0) return [];
      const ydoc = ydocRef.current;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      const yEdges = ydoc.getMap<Y.Map<unknown>>('edges');
      const idMap = new Map<string, string>();
      for (const n of nodes) idMap.set(n.id, `n_${nanoid(8)}`);
      const created: string[] = [];
      ydoc.transact(() => {
        for (const n of nodes) {
          const id = idMap.get(n.id)!;
          created.push(id);
          writeSingleNode(yNodes, {
            ...n,
            id,
            x: n.x + originX,
            y: n.y + originY,
            parentId: n.parentId ? (idMap.get(n.parentId) ?? null) : null,
          });
        }
        for (const e of edges) {
          const source = idMap.get(e.source);
          const target = idMap.get(e.target);
          if (!source || !target) continue;
          writeSingleEdge(yEdges, {
            ...e,
            id: `e_${nanoid(8)}`,
            source,
            target,
          });
        }
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
      return created;
    },
    [canEdit],
  );

  const updateNodeProps = useCallback(
    (
      nodeId: string,
      patch: Partial<
        Pick<
          FlowNodeModel,
          | 'hyperlink'
          | 'points'
          | 'imageSrc'
          | 'crop'
          | 'embedUrl'
          | 'arrowEnd'
          | 'width'
          | 'height'
          | 'x'
          | 'y'
          | 'text'
        >
      >,
    ) => {
      if (!canEdit() || !ydocRef.current) return;
      const ydoc = ydocRef.current;
      const nMap = ydoc.getMap<Y.Map<unknown>>('nodes').get(nodeId);
      if (!(nMap instanceof Y.Map)) return;
      ydoc.transact(() => {
        for (const [k, v] of Object.entries(patch)) {
          if (k === 'text') continue;
          if (v !== undefined) nMap.set(k, v);
        }
        if (typeof patch.text === 'string') {
          let yText = nMap.get('text');
          if (!(yText instanceof Y.Text)) {
            yText = new Y.Text();
            nMap.set('text', yText);
          }
          applyTextDiff(yText as Y.Text, patch.text);
        }
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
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

      const diagramType = useEditorStore.getState().diagramType;
      const extendKind =
        diagramType === 'mindmap'
          ? 'topic'
          : diagramType === 'orgchart'
            ? 'orgPerson'
            : diagramType === 'bpmn'
              ? 'bpmnTask'
              : 'process';
      const def = getNodeKindSpec(extendKind).defaults;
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
          ...createNodeModel({
            kind: extendKind,
            locale: currentLocale(),
            x: nx,
            y: ny,
            text: diagramType === 'flowchart' ? i18n.t('nodes.nextStep') : undefined,
            parentId,
            currentStyle: useEditorStore.getState().currentNodeStyle,
          }),
          id: newId,
          zIndex: maxZ,
        });
        writeSingleEdge(
          yEdges,
          createEdgeModel(diagramType, {
            id: edgeId,
            source: sourceId,
            sourceHandle: dir,
            target: newId,
            targetHandle: oppositeHandle(dir),
            ...styleForNewEdge(useEditorStore.getState().currentEdgeStyle),
            routeType: getDiagramTypeSpec(diagramType).defaultEdge.routeType,
            endArrow: getDiagramTypeSpec(diagramType).defaultEdge.endArrow,
          }),
        );
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
      if (getDiagramTypeSpec(diagramType).features.treeKeys) {
        relayoutTreeRef.current?.();
      }
      return newId;
    },
    [canEdit],
  );

  const relayoutTreeRef = useRef<(() => void) | null>(null);

  const relayoutTree = useCallback(() => {
    if (!canEdit() || !ydocRef.current) return;
    const diagramType = useEditorStore.getState().diagramType;
    if (!getDiagramTypeSpec(diagramType).features.treeKeys) return;
    const ydoc = ydocRef.current;
    const current = readNodesAndEdges(ydoc);
    const laidOut = layoutTreeDiagram(
      current.nodes,
      current.edges,
      diagramType === 'orgchart' ? 'down' : 'right',
    );
    const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
    ydoc.transact(() => {
      for (const node of laidOut) {
        const nMap = yNodes.get(node.id);
        if (!(nMap instanceof Y.Map)) continue;
        nMap.set('x', node.x);
        nMap.set('y', node.y);
      }
    }, LOCAL_ORIGIN);
  }, [canEdit]);

  relayoutTreeRef.current = relayoutTree;

  const insertTreeNode = useCallback(
    (sourceId: string, mode: 'child' | 'sibling'): string | null => {
      if (!canEdit() || !ydocRef.current) return null;
      const diagramType = useEditorStore.getState().diagramType;
      if (!getDiagramTypeSpec(diagramType).features.treeKeys) return null;
      const ydoc = ydocRef.current;
      const current = readNodesAndEdges(ydoc);
      const source = current.nodes.find((node) => node.id === sourceId);
      if (!source) return null;
      const kind = diagramType === 'orgchart' ? 'orgPerson' : 'topic';
      let parentId = sourceId;
      if (mode === 'sibling') {
        const incoming = current.edges.find((edge) => edge.target === sourceId);
        if (!incoming) return insertTreeNode(sourceId, 'child');
        parentId = incoming.source;
      }
      const parent = current.nodes.find((node) => node.id === parentId) ?? source;
      const newId = `n_${nanoid(8)}`;
      const yNodes = ydoc.getMap<Y.Map<unknown>>('nodes');
      const yEdges = ydoc.getMap<Y.Map<unknown>>('edges');
      ydoc.transact(() => {
        writeSingleNode(yNodes, {
          ...createNodeModel({
            kind,
            locale: currentLocale(),
            x: parent.x + parent.width + 80,
            y: parent.y,
            currentStyle: useEditorStore.getState().currentNodeStyle,
          }),
          id: newId,
          zIndex: 20,
        });
        writeSingleEdge(
          yEdges,
          createEdgeModel(diagramType, {
            id: `e_${nanoid(8)}`,
            source: parentId,
            target: newId,
            sourceHandle: diagramType === 'orgchart' ? 'bottom' : 'right',
            targetHandle: diagramType === 'orgchart' ? 'top' : 'left',
          }),
        );
      }, LOCAL_ORIGIN);
      undoRef.current?.stopCapturing();
      relayoutTree();
      return newId;
    },
    [canEdit, relayoutTree],
  );

  const insertTreeChild = useCallback(
    (sourceId: string) => insertTreeNode(sourceId, 'child'),
    [insertTreeNode],
  );
  const insertTreeSibling = useCallback(
    (sourceId: string) => insertTreeNode(sourceId, 'sibling'),
    [insertTreeNode],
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
        writeSingleEdge(
          yEdges,
          createEdgeModel(useEditorStore.getState().diagramType, {
            id,
            source: input.source,
            sourceHandle: input.sourceHandle,
            target: input.target,
            targetHandle: input.targetHandle,
            ...styleForNewEdge(useEditorStore.getState().currentEdgeStyle),
          }),
        );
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
          ...nodes.filter((n) => getNodeKindSpec(n.type).interaction.container),
          ...nodes.filter((n) => !getNodeKindSpec(n.type).interaction.container),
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

  const broadcastLaser = useCallback((points: Point2D[] | null) => {
    providerRef.current?.awareness?.setLocalStateField('laser', points);
  }, []);

  return useMemo(
    () => ({
      nodes: diagram.nodes,
      edges: diagram.edges,
      addNode,
      insertNode,
      insertLibraryItems,
      updateNodeProps,
      quickExtendNode,
      insertTreeChild,
      insertTreeSibling,
      relayoutTree,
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
      broadcastLaser,
    }),
    [
      diagram.nodes,
      diagram.edges,
      addNode,
      insertNode,
      insertLibraryItems,
      updateNodeProps,
      quickExtendNode,
      insertTreeChild,
      insertTreeSibling,
      relayoutTree,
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
      broadcastLaser,
    ],
  );
}
