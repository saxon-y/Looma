import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  ConnectionMode,
  ReactFlow,
  SelectionMode,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type OnSelectionChangeParams,
  type Viewport,
} from '@xyflow/react';
import {
  hasMinRole,
  NODE_DEFAULTS,
  type CommentThreadDTO,
  type DocumentMemberDTO,
  type FlowNodeModel,
  type FlowNodeType,
  type HandlePosition,
} from '@looma/shared';
import { useTranslation } from 'react-i18next';
import type { YjsDocumentApi } from '../collab/useYjsDocument';
import { styleForNewNode } from '../lib/currentStyle';
import { useEditorStore, type AlignmentGuide } from '../stores/useEditorStore';
import { FLOW_EDGE_TYPES, type CustomFlowEdgeData } from './edges/FlowEdge';
import { FLOW_NODE_TYPES, type CustomFlowNodeData } from './nodes/FlowNodes';
import {
  AlignmentGuidesOverlay,
  CommentPinsLayer,
  computeThreadPinPosition,
  RemoteCursorsOverlay,
  LaserTrailsOverlay,
} from './Overlays';
import { CanvasTools } from './CanvasTools';
import { ShapeCreateLayer } from './ShapeCreateLayer';
import { compressImageFile } from './shapePaint';
import { LibraryPanel } from '../components/LibraryPanel';

export interface FlowCanvasHandle {
  fitToContent: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  focusThread: (thread: CommentThreadDTO) => void;
}

interface FlowCanvasProps {
  docId: string;
  shareToken: string | null;
  yjs: YjsDocumentApi;
  members: DocumentMemberDTO[];
  onNeedGuestName: () => void;
}

const NODE_TOOL_SET = new Set<string>([
  'startEnd',
  'process',
  'decision',
  'io',
  'subprocess',
  'text',
  'frame',
  'ellipse',
  'sticky',
]);
const DRAW_TOOL_SET = new Set<string>([
  'freedraw',
  'line',
  'eraser',
  'lasso',
  'laser',
  'bucket',
]);

const SNAP_GRID: [number, number] = [10, 10];
const PAN_ON_DRAG_DEFAULT = [1, 2];
const PRO_OPTIONS = { hideAttribution: true };

interface ContextMenuState {
  screenX: number;
  screenY: number;
  flowX: number;
  flowY: number;
  nodeId: string | null;
}

function getAbsolutePos(
  node: FlowNodeModel,
  nodeMap: Map<string, FlowNodeModel>,
): { x: number; y: number } {
  let x = node.x;
  let y = node.y;
  let pid = node.parentId;
  const seen = new Set<string>([node.id]);
  while (pid && !seen.has(pid)) {
    seen.add(pid);
    const parent = nodeMap.get(pid);
    if (!parent) break;
    x += parent.x;
    y += parent.y;
    pid = parent.parentId;
  }
  return { x, y };
}

function sameIdSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export const FlowCanvas = forwardRef<FlowCanvasHandle, FlowCanvasProps>(
  function FlowCanvas({ docId, shareToken, yjs, members, onNeedGuestName }, ref) {
    const { t } = useTranslation();
    const reactFlow = useReactFlow();
    const myRole = useEditorStore((s) => s.myRole);
    const activeTool = useEditorStore((s) => s.activeTool);
    const setActiveTool = useEditorStore((s) => s.setActiveTool);
    const selectedNodeIds = useEditorStore((s) => s.selectedNodeIds);
    const selectedEdgeIds = useEditorStore((s) => s.selectedEdgeIds);
    const setSelection = useEditorStore((s) => s.setSelection);
    const setEditingNodeId = useEditorStore((s) => s.setEditingNodeId);
    const setEditingEdgeId = useEditorStore((s) => s.setEditingEdgeId);
    const gridVisible = useEditorStore((s) => s.gridVisible);
    const snapToGrid = useEditorStore((s) => s.snapToGrid);
    const setZoom = useEditorStore((s) => s.setZoom);
    const setAlignmentGuides = useEditorStore((s) => s.setAlignmentGuides);
    const setPendingCommentAnchor = useEditorStore(
      (s) => s.setPendingCommentAnchor,
    );
    const setActiveThreadId = useEditorStore((s) => s.setActiveThreadId);
    const triggerPulseThread = useEditorStore((s) => s.triggerPulseThread);
    const followingClientId = useEditorStore((s) => s.followingClientId);
    const setFollowingClientId = useEditorStore((s) => s.setFollowingClientId);
    const peers = useEditorStore((s) => s.peers);
    const showToast = useEditorStore((s) => s.showToast);

    const canEdit = hasMinRole(myRole, 'editor');
    const canComment = hasMinRole(myRole, 'commenter');

    const [spaceHeld, setSpaceHeld] = useState(false);
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
    const [rfNodes, setRfNodes] = useState<Node<CustomFlowNodeData>[]>([]);
    const [rfEdges, setRfEdges] = useState<Edge<CustomFlowEdgeData>[]>([]);

    // Mutable refs keep React Flow callbacks 100% referentially stable
    const yjsRef = useRef(yjs);
    yjsRef.current = yjs;
    const canEditRef = useRef(canEdit);
    canEditRef.current = canEdit;
    const canCommentRef = useRef(canComment);
    canCommentRef.current = canComment;

    const nodeMap = useMemo(
      () => new Map(yjs.nodes.map((n) => [n.id, n])),
      [yjs.nodes],
    );
    const nodeMapRef = useRef(nodeMap);
    nodeMapRef.current = nodeMap;

    const draggingIdsRef = useRef<Set<string>>(new Set());
    const resizingIdsRef = useRef<Set<string>>(new Set());
    const dragInitialRef = useRef<Map<string, { x: number; y: number }>>(
      new Map(),
    );
    const dragFinalRef = useRef<Map<string, { x: number; y: number }>>(
      new Map(),
    );
    const didInitialFitRef = useRef(false);

    // Stable node/edge data callbacks (never recreate across renders)
    const stableTextChange = useCallback((nodeId: string, text: string) => {
      yjsRef.current.updateNodeText(nodeId, text);
    }, []);

    const stableResizeStart = useCallback((nodeId: string) => {
      resizingIdsRef.current.add(nodeId);
    }, []);

    const stableResizeEnd = useCallback(
      (nodeId: string, width: number, height: number, x: number, y: number) => {
        yjsRef.current.updateNodeDimensions(nodeId, width, height, x, y);
        resizingIdsRef.current.delete(nodeId);
      },
      [],
    );

    const stableQuickExtend = useCallback(
      (nodeId: string, dir: HandlePosition) => {
        const created = yjsRef.current.quickExtendNode(nodeId, dir);
        if (created) {
          useEditorStore.getState().setSelection([created], []);
          useEditorStore.getState().setEditingNodeId(created);
        }
      },
      [],
    );

    const stableAddCommentOnNode = useCallback((nodeId: string) => {
      if (!canCommentRef.current) return;
      const nm = nodeMapRef.current;
      const m = nm.get(nodeId);
      if (!m) return;
      const abs = getAbsolutePos(m, nm);
      useEditorStore.getState().setPendingCommentAnchor({
        anchorType: 'node',
        targetNodeId: nodeId,
        anchorX: abs.x + m.width - 4,
        anchorY: abs.y - 4,
      });
    }, []);

    const stableEdgeLabelChange = useCallback((edgeId: string, label: string) => {
      yjsRef.current.updateEdgeLabel(edgeId, label);
    }, []);

    // Sync Yjs CRDT nodes -> React Flow local controlled nodes
    // Preserves active dragged node local position & measured metadata so React Flow never fights Yjs echoes
    useEffect(() => {
      const sorted = [...yjs.nodes].sort((a, b) => {
        if (a.type === 'frame' && b.type !== 'frame') return -1;
        if (a.type !== 'frame' && b.type === 'frame') return 1;
        return a.zIndex - b.zIndex;
      });
      const draggable =
        canEdit && activeTool !== 'comment' && activeTool !== 'pan' && !spaceHeld;
      const selectable = activeTool !== 'pan' && !spaceHeld;
      const selSet = new Set(useEditorStore.getState().selectedNodeIds);

      setRfNodes((prev) => {
        const prevMap = new Map(prev.map((n) => [n.id, n]));
        return sorted.map((m) => {
          const existing = prevMap.get(m.id);
          const isBeingDragged = draggingIdsRef.current.has(m.id);
          const isBeingResized = resizingIdsRef.current.has(m.id);
          const keepLocalGeometry = Boolean(existing) && (isBeingDragged || isBeingResized);
          return {
            ...(existing ?? {}),
            id: m.id,
            type: m.type,
            position:
              keepLocalGeometry && existing
                ? existing.position
                : { x: m.x, y: m.y },
            width: keepLocalGeometry && existing?.width != null ? existing.width : m.width,
            height: keepLocalGeometry && existing?.height != null ? existing.height : m.height,
            parentId:
              m.parentId && nodeMap.has(m.parentId) ? m.parentId : undefined,
            selected: existing ? Boolean(existing.selected) : selSet.has(m.id),
            zIndex: m.zIndex,
            draggable,
            selectable,
            data: {
              model: m,
              onTextChange: stableTextChange,
              onResizeStart: stableResizeStart,
              onResizeEnd: stableResizeEnd,
              onQuickExtend: stableQuickExtend,
              onAddComment: stableAddCommentOnNode,
            },
          };
        });
      });
    }, [
      yjs.nodes,
      nodeMap,
      canEdit,
      activeTool,
      spaceHeld,
      stableTextChange,
      stableResizeStart,
      stableResizeEnd,
      stableQuickExtend,
      stableAddCommentOnNode,
    ]);

    // Sync programmatic selection changes (e.g., quick-add, duplicate, paste) -> rfNodes
    useEffect(() => {
      const selSet = new Set(selectedNodeIds);
      setRfNodes((prev) => {
        let changed = false;
        const next = prev.map((n) => {
          const want = selSet.has(n.id);
          if (Boolean(n.selected) === want) return n;
          changed = true;
          return { ...n, selected: want };
        });
        return changed ? next : prev;
      });
    }, [selectedNodeIds]);

    // Sync Yjs CRDT edges -> React Flow local controlled edges
    useEffect(() => {
      const selSet = new Set(useEditorStore.getState().selectedEdgeIds);
      setRfEdges((prev) => {
        const prevMap = new Map(prev.map((e) => [e.id, e]));
        return yjs.edges.map((e) => {
          const existing = prevMap.get(e.id);
          return {
            id: e.id,
            type: 'flow',
            source: e.source,
            sourceHandle: e.sourceHandle,
            target: e.target,
            targetHandle: e.targetHandle,
            selected: existing ? Boolean(existing.selected) : selSet.has(e.id),
            data: {
              model: e,
              onLabelChange: stableEdgeLabelChange,
            },
          };
        });
      });
    }, [yjs.edges, stableEdgeLabelChange]);

    // Initial fit view once nodes load
    useEffect(() => {
      if (!didInitialFitRef.current && yjs.nodes.length > 0) {
        didInitialFitRef.current = true;
        setTimeout(() => {
          void reactFlow.fitView({ padding: 0.22, maxZoom: 1.1, duration: 240 });
        }, 60);
      }
    }, [yjs.nodes.length, reactFlow]);

    // Follow Mode viewport synchronization
    const followedPeer = useMemo(
      () =>
        followingClientId !== null
          ? peers.find((p) => p.clientId === followingClientId) ?? null
          : null,
      [peers, followingClientId],
    );

    useEffect(() => {
      if (followingClientId !== null && !followedPeer) {
        setFollowingClientId(null);
        showToast(t('canvas.followLeft'));
      }
    }, [followingClientId, followedPeer, setFollowingClientId, showToast, t]);

    useEffect(() => {
      if (followedPeer?.viewport) {
        void reactFlow.setViewport(followedPeer.viewport, { duration: 180 });
      }
    }, [followedPeer?.viewport, reactFlow]);

    useImperativeHandle(
      ref,
      () => ({
        fitToContent: () => {
          void reactFlow.fitView({ padding: 0.2, maxZoom: 1.2, duration: 260 });
        },
        zoomIn: () => {
          void reactFlow.zoomIn({ duration: 160 });
        },
        zoomOut: () => {
          void reactFlow.zoomOut({ duration: 160 });
        },
        resetZoom: () => {
          void reactFlow.zoomTo(1, { duration: 160 });
        },
        focusThread: (thread) => {
          const pos = computeThreadPinPosition(thread, nodeMapRef.current);
          if (pos.orphaned) {
            showToast(t('canvas.commentOrphaned'));
            return;
          }
          void reactFlow.setCenter(pos.x, pos.y, { zoom: 1.15, duration: 360 });
          setActiveThreadId(thread.id);
          triggerPulseThread(thread.id);
        },
      }),
      [reactFlow, setActiveThreadId, triggerPulseThread, showToast],
    );

    // Collect distinct edge stroke colors for crisp SVG marker definitions
    const markerColors = useMemo(() => {
      const set = new Set<string>(['#4B5563', '#2563EB']);
      for (const e of yjs.edges) {
        if (e.stroke) set.add(e.stroke);
      }
      return Array.from(set);
    }, [yjs.edges]);

    // Standard React Flow controlled change handlers
    const handleNodesChange = useCallback(
      (changes: NodeChange<Node<CustomFlowNodeData>>[]) => {
        setRfNodes((nds) => applyNodeChanges(changes, nds));
      },
      [],
    );

    const handleEdgesChange = useCallback(
      (changes: EdgeChange<Edge<CustomFlowEdgeData>>[]) => {
        setRfEdges((eds) => applyEdgeChanges(changes, eds));
      },
      [],
    );

    // Referentially-stable selection sync -> Zustand & Yjs Awareness (zero loop risk)
    const handleSelectionChange = useCallback(
      ({ nodes, edges }: OnSelectionChangeParams) => {
        const nIds = nodes.map((n) => n.id);
        const eIds = edges.map((e) => e.id);
        const nm = nodeMapRef.current;

        const expanded = new Set<string>(nIds);
        if (nIds.length === 1) {
          const only = nm.get(nIds[0]);
          if (only?.groupId) {
            for (const cand of yjsRef.current.nodes) {
              if (cand.groupId === only.groupId) expanded.add(cand.id);
            }
          }
        }
        const finalNodes = Array.from(expanded);
        const cur = useEditorStore.getState();
        if (
          sameIdSet(cur.selectedNodeIds, finalNodes) &&
          sameIdSet(cur.selectedEdgeIds, eIds)
        ) {
          return;
        }
        cur.setSelection(finalNodes, eIds);
        yjsRef.current.broadcastSelection(finalNodes);
      },
      [],
    );

    const handleConnect = useCallback((conn: Connection) => {
      if (!canEditRef.current || !conn.source || !conn.target) return;
      const sh = (conn.sourceHandle as HandlePosition) || 'bottom';
      const th = (conn.targetHandle as HandlePosition) || 'top';
      yjsRef.current.addEdge({
        source: conn.source,
        sourceHandle: sh,
        target: conn.target,
        targetHandle: th,
      });
    }, []);

    // Drag lifecycle: local animation while moving, Yjs commit on pointer up, single Undo step, Frame auto-containment
    const handleNodeDragStart = useCallback(
      (_e: unknown, _node: Node, draggedNodes: Node[]) => {
        const init = new Map<string, { x: number; y: number }>();
        const ids = new Set<string>();
        for (const dn of draggedNodes) {
          ids.add(dn.id);
          init.set(dn.id, { x: dn.position.x, y: dn.position.y });
        }
        draggingIdsRef.current = ids;
        dragInitialRef.current = init;
        dragFinalRef.current = new Map(init);
      },
      [],
    );

    const handleNodeDrag = useCallback(
      (_e: unknown, activeNode: Node, draggedNodes: Node[]) => {
        if (!canEditRef.current) return;
        const nm = nodeMapRef.current;
        const draggedIds = new Set(draggedNodes.map((n) => n.id));
        const guides: AlignmentGuide[] = [];
        let snapDx = 0;
        let snapDy = 0;

        const activeModel = nm.get(activeNode.id);
        if (draggedNodes.length === 1 && activeModel && activeModel.type !== 'frame') {
          const threshold = 6;
          const ax1 = activeNode.position.x;
          const aw = activeModel.width;
          const axc = ax1 + aw / 2;
          const ax2 = ax1 + aw;
          const ay1 = activeNode.position.y;
          const ah = activeModel.height;
          const ayc = ay1 + ah / 2;
          const ay2 = ay1 + ah;

          let bestXDist = threshold + 1;
          let bestYDist = threshold + 1;
          let xGuide: AlignmentGuide | null = null;
          let yGuide: AlignmentGuide | null = null;

          for (const other of yjsRef.current.nodes) {
            if (draggedIds.has(other.id) || other.type === 'frame') continue;
            if ((other.parentId ?? null) !== (activeModel.parentId ?? null)) continue;

            const oxs = [other.x, other.x + other.width / 2, other.x + other.width];
            const axs = [ax1, axc, ax2];
            for (const ax of axs) {
              for (const ox of oxs) {
                const dist = Math.abs(ox - ax);
                if (dist < bestXDist) {
                  bestXDist = dist;
                  snapDx = ox - ax;
                  xGuide = {
                    orientation: 'v',
                    pos: ox,
                    start: Math.min(ay1, other.y) - 24,
                    end: Math.max(ay2, other.y + other.height) + 24,
                  };
                }
              }
            }

            const oys = [other.y, other.y + other.height / 2, other.y + other.height];
            const ays = [ay1, ayc, ay2];
            for (const ay of ays) {
              for (const oy of oys) {
                const dist = Math.abs(oy - ay);
                if (dist < bestYDist) {
                  bestYDist = dist;
                  snapDy = oy - ay;
                  yGuide = {
                    orientation: 'h',
                    pos: oy,
                    start: Math.min(ax1, other.x) - 24,
                    end: Math.max(ax2, other.x + other.width) + 24,
                  };
                }
              }
            }
          }

          if (xGuide) guides.push(xGuide);
          if (yGuide) guides.push(yGuide);
        }

        useEditorStore.getState().setAlignmentGuides(guides);

        const updates = draggedNodes.map((dn) => {
          const nx = dn.position.x + snapDx;
          const ny = dn.position.y + snapDy;
          dragFinalRef.current.set(dn.id, { x: nx, y: ny });
          return { id: dn.id, x: nx, y: ny };
        });

        // Apply magnetic snap visually if active. Document writes wait until drag stop.
        if (snapDx !== 0 || snapDy !== 0) {
          const snapMap = new Map(updates.map((u) => [u.id, u]));
          setRfNodes((prev) =>
            prev.map((n) => {
              const u = snapMap.get(n.id);
              return u ? { ...n, position: { x: u.x, y: u.y } } : n;
            }),
          );
        }
      },
      [],
    );

    const handleNodeDragStop = useCallback(
      (_e: unknown, _node: Node, draggedNodes: Node[]) => {
        useEditorStore.getState().setAlignmentGuides([]);
        if (!canEditRef.current) {
          draggingIdsRef.current.clear();
          return;
        }

        yjsRef.current.commitNodeDragPositions(
          dragInitialRef.current,
          dragFinalRef.current,
        );
        draggingIdsRef.current.clear();

        // Frame auto-containment for single dragged non-frame node
        if (draggedNodes.length === 1) {
          const dn = draggedNodes[0];
          const nm = nodeMapRef.current;
          const model = nm.get(dn.id);
          if (model && model.type !== 'frame') {
            const finalPos = dragFinalRef.current.get(dn.id) ?? dn.position;
            let absX = finalPos.x;
            let absY = finalPos.y;
            if (model.parentId) {
              const curParent = nm.get(model.parentId);
              if (curParent) {
                absX += curParent.x;
                absY += curParent.y;
              }
            }
            const cx = absX + model.width / 2;
            const cy = absY + model.height / 2;

            const targetFrame = yjsRef.current.nodes.find(
              (f) =>
                f.type === 'frame' &&
                f.id !== model.id &&
                cx >= f.x &&
                cx <= f.x + f.width &&
                cy >= f.y &&
                cy <= f.y + f.height,
            );

            const nextParentId = targetFrame ? targetFrame.id : null;
            if (nextParentId !== (model.parentId ?? null)) {
              const nextX = targetFrame ? absX - targetFrame.x : absX;
              const nextY = targetFrame ? absY - targetFrame.y : absY;
              yjsRef.current.attachNodeToFrame(model.id, nextParentId, nextX, nextY);
            }
          }
        }
      },
      [],
    );

    // Click on pane: place shape, place canvas comment, or close menus
    const handlePaneClick = useCallback(
      (e: React.MouseEvent) => {
        setContextMenu(null);
        setEditingNodeId(null);
        setEditingEdgeId(null);

        const flowPos = reactFlow.screenToFlowPosition({
          x: e.clientX,
          y: e.clientY,
        });

        const curTool = useEditorStore.getState().activeTool;
        if (curTool === 'comment') {
          if (!canCommentRef.current) {
            showToast(t('canvas.viewOnlyComment'));
            return;
          }
          setPendingCommentAnchor({
            anchorType: 'canvas',
            targetNodeId: null,
            anchorX: Math.round(flowPos.x),
            anchorY: Math.round(flowPos.y),
          });
          return;
        }

        if (curTool === 'embed' && canEditRef.current) {
          const url = window.prompt(t('canvas.embedPrompt'), 'https://');
          if (url) {
            const def = NODE_DEFAULTS.embed;
            const created = yjsRef.current.insertNode({
              type: 'embed',
              x: flowPos.x - def.width / 2,
              y: flowPos.y - def.height / 2,
              width: def.width,
              height: def.height,
              text: '',
              style: styleForNewNode('embed', useEditorStore.getState().currentNodeStyle),
              parentId: null,
              groupId: null,
              embedUrl: url,
            });
            if (created) setSelection([created], []);
          }
          setActiveTool('select');
          return;
        }

        // Shape tools create by drag on ShapeCreateLayer.
      },
      [
        reactFlow,
        setSelection,
        setActiveTool,
        setEditingNodeId,
        setEditingEdgeId,
        setPendingCommentAnchor,
        showToast,
        t,
      ],
    );

    const handleNodeClick = useCallback(
      (e: React.MouseEvent, node: Node) => {
        setContextMenu(null);
        if (useEditorStore.getState().activeTool === 'comment') {
          e.stopPropagation();
          if (!canCommentRef.current) {
            showToast(t('canvas.viewOnlyComment'));
            return;
          }
          stableAddCommentOnNode(node.id);
        }
      },
      [stableAddCommentOnNode, showToast, t],
    );

    // Drag & Drop shape from LeftToolbar
    const handleDragOver = useCallback((e: React.DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }, []);

    const handleDrop = useCallback(
      (e: React.DragEvent) => {
        e.preventDefault();
        if (!canEditRef.current) return;
        const imageFile = Array.from(e.dataTransfer.files).find((f) =>
          f.type.startsWith('image/'),
        );
        const pos = reactFlow.screenToFlowPosition({
          x: e.clientX,
          y: e.clientY,
        });
        if (imageFile) {
          void compressImageFile(imageFile).then((img) => {
            const created = yjsRef.current.insertNode({
              type: 'image',
              x: pos.x - img.width / 4,
              y: pos.y - img.height / 4,
              width: Math.min(420, img.width),
              height: Math.min(280, img.height),
              text: '',
              style: styleForNewNode('image', useEditorStore.getState().currentNodeStyle),
              parentId: null,
              groupId: null,
              imageSrc: img.dataUrl,
            });
            if (created) setSelection([created], []);
          });
          return;
        }
        const type = e.dataTransfer.getData(
          'application/x-looma-node-type',
        ) as FlowNodeType;
        if (!type || !NODE_TOOL_SET.has(type)) return;
        const def = NODE_DEFAULTS[type];
        const created = yjsRef.current.addNode(
          type,
          pos.x - def.width / 2,
          pos.y - def.height / 2,
        );
        if (created) {
          setSelection([created], []);
          setEditingNodeId(created);
        }
      },
      [reactFlow, setSelection, setEditingNodeId],
    );

    // Context menu handlers
    const handleNodeContextMenu = useCallback(
      (e: React.MouseEvent, node: Node) => {
        e.preventDefault();
        const curSel = useEditorStore.getState().selectedNodeIds;
        if (!curSel.includes(node.id)) {
          setSelection([node.id], []);
        }
        const fp = reactFlow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
        setContextMenu({
          screenX: e.clientX,
          screenY: e.clientY,
          flowX: fp.x,
          flowY: fp.y,
          nodeId: node.id,
        });
      },
      [setSelection, reactFlow],
    );

    const handlePaneContextMenu = useCallback(
      (e: MouseEvent | React.MouseEvent) => {
        e.preventDefault();
        const fp = reactFlow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
        setContextMenu({
          screenX: e.clientX,
          screenY: e.clientY,
          flowX: fp.x,
          flowY: fp.y,
          nodeId: null,
        });
      },
      [reactFlow],
    );

    const handleMoveStart = useCallback((event: unknown) => {
      if (event && useEditorStore.getState().followingClientId !== null) {
        useEditorStore.getState().setFollowingClientId(null);
      }
    }, []);

    const handleMove = useCallback((_e: unknown, vp: Viewport) => {
      useEditorStore.getState().setZoom(vp.zoom);
      yjsRef.current.broadcastViewport(vp);
    }, []);

    // Keyboard shortcuts
    useEffect(() => {
      const isTypingTarget = (el: EventTarget | null) => {
        if (!(el instanceof HTMLElement)) return false;
        const tag = el.tagName.toLowerCase();
        return tag === 'input' || tag === 'textarea' || el.isContentEditable;
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.code === 'Space' && !isTypingTarget(e.target)) {
          setSpaceHeld(true);
        }
        if (isTypingTarget(e.target)) return;

        const mod = e.metaKey || e.ctrlKey;
        const k = e.key.toLowerCase();
        const st = useEditorStore.getState();

        if (mod && k === 'z') {
          e.preventDefault();
          if (e.shiftKey) yjsRef.current.redo();
          else yjsRef.current.undo();
          return;
        }
        if (mod && k === 'y') {
          e.preventDefault();
          yjsRef.current.redo();
          return;
        }
        if (mod && k === 'd') {
          e.preventDefault();
          const created = yjsRef.current.duplicateNodes(st.selectedNodeIds);
          if (created.length > 0) st.setSelection(created, []);
          return;
        }
        if (mod && k === 'g') {
          e.preventDefault();
          yjsRef.current.toggleGroupNodes(st.selectedNodeIds);
          return;
        }
        if (mod && k === '0') {
          e.preventDefault();
          void reactFlow.fitView({ padding: 0.2, maxZoom: 1.2, duration: 240 });
          return;
        }
        if (mod && (k === '=' || k === '+')) {
          e.preventDefault();
          void reactFlow.zoomIn({ duration: 150 });
          return;
        }
        if (mod && k === '-') {
          e.preventDefault();
          void reactFlow.zoomOut({ duration: 150 });
          return;
        }

        if (e.key === 'Delete' || e.key === 'Backspace') {
          if (
            canEditRef.current &&
            (st.selectedNodeIds.length > 0 || st.selectedEdgeIds.length > 0)
          ) {
            e.preventDefault();
            yjsRef.current.deleteSelection(st.selectedNodeIds, st.selectedEdgeIds);
            st.setSelection([], []);
          }
          return;
        }

        if (e.key === 'Escape') {
          st.setActiveTool('select');
          st.setEditingNodeId(null);
          st.setEditingEdgeId(null);
          st.setPendingCommentAnchor(null);
          setContextMenu(null);
          return;
        }

        if (mod) return;
        if (k === 'v' && e.shiftKey) st.setActiveTool('lasso');
        else if (k === 'v') st.setActiveTool('select');
        else if (k === 'h') st.setActiveTool('pan');
        else if (k === 'l' && e.shiftKey && canEditRef.current) st.setActiveTool('line');
        else if (k === 'l' && canEditRef.current) st.setActiveTool('connector');
        else if (k === 'c' && canCommentRef.current) st.setActiveTool('comment');
        else if (k === 'r' && canEditRef.current) st.setActiveTool('process');
        else if (k === 'd' && canEditRef.current) st.setActiveTool('decision');
        else if (k === 'o' && e.shiftKey && canEditRef.current) st.setActiveTool('ellipse');
        else if (k === 'o' && canEditRef.current) st.setActiveTool('startEnd');
        else if (k === 't' && canEditRef.current) st.setActiveTool('text');
        else if (k === 'f' && canEditRef.current) st.setActiveTool('frame');
        else if (k === 'n' && canEditRef.current) st.setActiveTool('sticky');
        else if (k === 'p' && canEditRef.current) st.setActiveTool('freedraw');
        else if (k === 'e' && canEditRef.current) st.setActiveTool('eraser');
        else if (k === 'k') st.setActiveTool('laser');
        else if (k === 'b' && canEditRef.current) st.setActiveTool('bucket');
        else if (k === 'i' && canEditRef.current) st.setActiveTool('image');
      };

      const onKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'Space') setSpaceHeld(false);
      };

      const onPaste = (e: ClipboardEvent) => {
        if (!canEditRef.current) return;
        const file = Array.from(e.clipboardData?.files ?? []).find((f) =>
          f.type.startsWith('image/'),
        );
        if (!file) return;
        e.preventDefault();
        const center = reactFlow.screenToFlowPosition({
          x: window.innerWidth / 2,
          y: window.innerHeight / 2,
        });
        void compressImageFile(file).then((img) => {
          const created = yjsRef.current.insertNode({
            type: 'image',
            x: center.x - 140,
            y: center.y - 90,
            width: Math.min(420, img.width),
            height: Math.min(280, img.height),
            text: '',
            style: styleForNewNode('image', useEditorStore.getState().currentNodeStyle),
            parentId: null,
            groupId: null,
            imageSrc: img.dataUrl,
          });
          if (created) useEditorStore.getState().setSelection([created], []);
        });
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('paste', onPaste);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('paste', onPaste);
      };
    }, [reactFlow]);

    useEffect(() => {
      if (activeTool !== 'image' || !canEdit) return;
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/png,image/jpeg,image/webp';
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) {
          setActiveTool('select');
          return;
        }
        const center = reactFlow.screenToFlowPosition({
          x: window.innerWidth / 2,
          y: window.innerHeight / 2,
        });
        void compressImageFile(file).then((img) => {
          const created = yjsRef.current.insertNode({
            type: 'image',
            x: center.x - 140,
            y: center.y - 90,
            width: Math.min(420, img.width),
            height: Math.min(280, img.height),
            text: '',
            style: styleForNewNode('image', useEditorStore.getState().currentNodeStyle),
            parentId: null,
            groupId: null,
            imageSrc: img.dataUrl,
          });
          if (created) setSelection([created], []);
          setActiveTool('select');
        });
      };
      input.click();
    }, [activeTool, canEdit, reactFlow, setActiveTool, setSelection]);

    const cursorClass =
      activeTool === 'pan' || spaceHeld
        ? 'cursor-grab active:cursor-grabbing'
        : activeTool === 'comment' || NODE_TOOL_SET.has(activeTool) || DRAW_TOOL_SET.has(activeTool)
          ? 'cursor-crosshair'
          : '';

    const panOnDragProp =
      activeTool === 'pan' || spaceHeld ? true : PAN_ON_DRAG_DEFAULT;

    return (
      <div
        className={`relative w-full h-full ${cursorClass}`}
        onMouseMove={(e) => {
          const fp = reactFlow.screenToFlowPosition({
            x: e.clientX,
            y: e.clientY,
          });
          yjsRef.current.broadcastCursor(fp.x, fp.y);
        }}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          nodeTypes={FLOW_NODE_TYPES}
          edgeTypes={FLOW_EDGE_TYPES}
          onNodesChange={handleNodesChange}
          onEdgesChange={handleEdgesChange}
          connectionMode={ConnectionMode.Loose}
          snapToGrid={snapToGrid}
          snapGrid={SNAP_GRID}
          minZoom={0.15}
          maxZoom={4}
          panOnDrag={panOnDragProp}
          selectionOnDrag={activeTool === 'select' && !spaceHeld}
          nodesDraggable={canEdit && activeTool === 'select' && !spaceHeld}
          selectionMode={SelectionMode.Partial}
          panOnScroll
          deleteKeyCode={null}
          proOptions={PRO_OPTIONS}
          onSelectionChange={handleSelectionChange}
          onConnect={handleConnect}
          onNodeDragStart={handleNodeDragStart}
          onNodeDrag={handleNodeDrag}
          onNodeDragStop={handleNodeDragStop}
          onPaneClick={handlePaneClick}
          onNodeClick={handleNodeClick}
          onNodeContextMenu={handleNodeContextMenu}
          onPaneContextMenu={handlePaneContextMenu}
          onMoveStart={handleMoveStart}
          onMove={handleMove}
        >
          {/* SVG arrow markers per color */}
          <svg style={{ position: 'absolute', width: 0, height: 0 }}>
            <defs>
              {markerColors.map((color) => {
                const key = color.replace(/[^a-zA-Z0-9]/g, '') || 'default';
                return (
                  <React.Fragment key={key}>
                    <marker
                      id={`rf-arrowClosed-${key}`}
                      viewBox="0 0 12 12"
                      refX="10"
                      refY="6"
                      markerWidth="9"
                      markerHeight="9"
                      orient="auto-start-reverse"
                    >
                      <path d="M 1 2 L 10 6 L 1 10 z" fill={color} />
                    </marker>
                    <marker
                      id={`rf-arrowOpen-${key}`}
                      viewBox="0 0 12 12"
                      refX="10"
                      refY="6"
                      markerWidth="9"
                      markerHeight="9"
                      orient="auto-start-reverse"
                    >
                      <path
                        d="M 2 2 L 10 6 L 2 10"
                        fill="none"
                        stroke={color}
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </marker>
                  </React.Fragment>
                );
              })}
            </defs>
          </svg>

          {gridVisible && (
            <Background
              variant={BackgroundVariant.Dots}
              gap={20}
              size={1.25}
              color="#D8DCE2"
            />
          )}

          <AlignmentGuidesOverlay />
          <RemoteCursorsOverlay />
          <LaserTrailsOverlay />
          <CommentPinsLayer
            docId={docId}
            shareToken={shareToken}
            nodes={yjs.nodes}
            members={members}
            onNeedGuestName={onNeedGuestName}
          />
        </ReactFlow>

        <CanvasTools yjs={yjs} canEdit={canEdit} />
        <ShapeCreateLayer yjs={yjs} canEdit={canEdit} />
        <LibraryPanel
          yjs={yjs}
          origin={reactFlow.screenToFlowPosition({
            x: window.innerWidth / 2,
            y: window.innerHeight / 2,
          })}
        />

        {/* Empty canvas minimalist welcome hint */}
        {yjs.nodes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="text-center px-6 py-4 rounded-xl bg-white/80 border border-[#E5E7EB]/80 backdrop-blur-xs">
              <p className="text-[14px] font-medium text-[#374151]">
                {t('canvas.emptyTitle')}
              </p>
              <p className="text-[12px] text-[#9CA3AF] mt-1">
                {t('canvas.emptyHint')}
              </p>
            </div>
          </div>
        )}

        {/* Right-click Context Menu */}
        {contextMenu && (
          <div
            className="fixed z-50 w-44 bg-white border border-[#E5E7EB] rounded-lg shadow-[0_6px_20px_rgba(0,0,0,0.08)] py-1 text-[12.5px] text-[#1F2937]"
            style={{ left: contextMenu.screenX, top: contextMenu.screenY }}
            onMouseLeave={() => setContextMenu(null)}
          >
            {contextMenu.nodeId ? (
              <>
                {canComment && (
                  <button
                    type="button"
                    onClick={() => {
                      stableAddCommentOnNode(contextMenu.nodeId!);
                      setContextMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F3F4F6]"
                  >
                    {t('canvas.addNodeComment')}
                  </button>
                )}
                {canEdit && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const ids = yjsRef.current.duplicateNodes(selectedNodeIds);
                        if (ids.length > 0) setSelection(ids, []);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-[#F3F4F6]"
                    >
                      {t('canvas.duplicate')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        yjsRef.current.reorderLayer(selectedNodeIds, 'front');
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-[#F3F4F6]"
                    >
                      {t('canvas.bringFront')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        yjsRef.current.reorderLayer(selectedNodeIds, 'back');
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-[#F3F4F6]"
                    >
                      {t('canvas.sendBack')}
                    </button>
                    {selectedNodeIds.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          yjsRef.current.toggleGroupNodes(selectedNodeIds);
                          setContextMenu(null);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#F3F4F6]"
                      >
                        {t('canvas.group')}
                      </button>
                    )}
                    <div className="my-1 border-t border-[#F3F4F6]" />
                    <button
                      type="button"
                      onClick={() => {
                        yjsRef.current.deleteSelection(
                          selectedNodeIds,
                          selectedEdgeIds,
                        );
                        setSelection([], []);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left text-[#DC2626] hover:bg-[#FEF2F2]"
                    >
                      {t('canvas.delete')}
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                {canComment && (
                  <button
                    type="button"
                    onClick={() => {
                      setPendingCommentAnchor({
                        anchorType: 'canvas',
                        targetNodeId: null,
                        anchorX: Math.round(contextMenu.flowX),
                        anchorY: Math.round(contextMenu.flowY),
                      });
                      setContextMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F3F4F6]"
                  >
                    {t('canvas.addCanvasComment')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    void reactFlow.fitView({
                      padding: 0.2,
                      maxZoom: 1.2,
                      duration: 240,
                    });
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F3F4F6]"
                >
                  {t('canvas.fitView')}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  },
);
