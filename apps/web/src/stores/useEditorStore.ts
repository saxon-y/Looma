import { create } from 'zustand';
import {
  isPlaceableTool,
  type DiagramType,
  type EffectiveRole,
  type FlowNodeStyle,
  type FlowNodeType,
} from '@looma/shared';
import {
  DEFAULT_CURRENT_EDGE_STYLE,
  DEFAULT_CURRENT_NODE_STYLE,
  type CurrentEdgeStyle,
} from '../lib/currentStyle';

export type ActiveTool =
  | 'select'
  | 'pan'
  | 'connector'
  | 'comment'
  | 'lasso'
  | 'line'
  | 'freedraw'
  | 'eraser'
  | 'laser'
  | 'bucket'
  | 'image'
  | 'embed'
  | 'library'
  | FlowNodeType;
export type SyncStatus = 'synced' | 'syncing' | 'offline';
export type RightPanelTab = 'closed' | 'style' | 'comments';
export type CommentFilter = 'open' | 'resolved' | 'mine';

export interface AlignmentGuide {
  orientation: 'h' | 'v';
  pos: number;
  start: number;
  end: number;
}

export interface PendingCommentAnchor {
  anchorType: 'node' | 'canvas';
  targetNodeId: string | null;
  anchorX: number;
  anchorY: number;
}

export interface OnlinePeer {
  clientId: number;
  actorId: string;
  name: string;
  color: string;
  role: EffectiveRole;
  cursor: { x: number; y: number; lastMovedAt: number } | null;
  selectedNodeIds: string[];
  viewport: { x: number; y: number; zoom: number } | null;
  laser: Array<{ x: number; y: number }> | null;
}

interface EditorState {
  myRole: EffectiveRole;
  docTitle: string;
  diagramType: DiagramType;
  activeTool: ActiveTool;
  selectedNodeIds: string[];
  selectedEdgeIds: string[];
  editingNodeId: string | null;
  editingEdgeId: string | null;
  rightPanelTab: RightPanelTab;
  commentFilter: CommentFilter;
  activeThreadId: string | null;
  pulsingThreadId: string | null;
  pendingCommentAnchor: PendingCommentAnchor | null;
  hideCommentPins: boolean;
  gridVisible: boolean;
  snapToGrid: boolean;
  followingClientId: number | null;
  syncStatus: SyncStatus;
  hasUnsyncedChanges: boolean;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  peers: OnlinePeer[];
  alignmentGuides: AlignmentGuide[];
  toastMessage: string | null;
  permissionNotice: string | null;
  currentFill: string;
  currentStroke: string;
  currentNodeStyle: FlowNodeStyle;
  currentEdgeStyle: CurrentEdgeStyle;

  setMyRole: (role: EffectiveRole) => void;
  setDocTitle: (title: string) => void;
  setDiagramType: (diagramType: DiagramType) => void;
  setActiveTool: (tool: ActiveTool) => void;
  setSelection: (nodeIds: string[], edgeIds: string[]) => void;
  setEditingNodeId: (id: string | null) => void;
  setEditingEdgeId: (id: string | null) => void;
  setRightPanelTab: (tab: RightPanelTab) => void;
  setCommentFilter: (filter: CommentFilter) => void;
  setActiveThreadId: (id: string | null) => void;
  triggerPulseThread: (id: string) => void;
  setPendingCommentAnchor: (anchor: PendingCommentAnchor | null) => void;
  toggleHideCommentPins: () => void;
  toggleGridVisible: () => void;
  toggleSnapToGrid: () => void;
  setFollowingClientId: (clientId: number | null) => void;
  setSyncStatus: (status: SyncStatus, hasUnsynced?: boolean) => void;
  setUndoState: (canUndo: boolean, canRedo: boolean) => void;
  setZoom: (zoom: number) => void;
  setPeers: (peers: OnlinePeer[]) => void;
  setAlignmentGuides: (guides: AlignmentGuide[]) => void;
  showToast: (msg: string) => void;
  setPermissionNotice: (msg: string | null) => void;
  setCurrentFill: (color: string) => void;
  setCurrentStroke: (color: string) => void;
  patchCurrentNodeStyle: (patch: Partial<FlowNodeStyle>) => void;
  patchCurrentEdgeStyle: (patch: Partial<CurrentEdgeStyle>) => void;
  resetForDocument: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;
let pulseTimer: ReturnType<typeof setTimeout> | null = null;

function sameIds(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export const useEditorStore = create<EditorState>((set) => ({
  myRole: 'viewer',
  docTitle: '',
  diagramType: 'flowchart',
  activeTool: 'select',
  selectedNodeIds: [],
  selectedEdgeIds: [],
  editingNodeId: null,
  editingEdgeId: null,
  rightPanelTab: 'closed',
  commentFilter: 'open',
  activeThreadId: null,
  pulsingThreadId: null,
  pendingCommentAnchor: null,
  hideCommentPins: false,
  gridVisible: true,
  snapToGrid: true,
  followingClientId: null,
  syncStatus: 'syncing',
  hasUnsyncedChanges: false,
  canUndo: false,
  canRedo: false,
  zoom: 1,
  peers: [],
  alignmentGuides: [],
  toastMessage: null,
  permissionNotice: null,
  currentFill: DEFAULT_CURRENT_NODE_STYLE.fill,
  currentStroke: DEFAULT_CURRENT_NODE_STYLE.stroke,
  currentNodeStyle: { ...DEFAULT_CURRENT_NODE_STYLE },
  currentEdgeStyle: { ...DEFAULT_CURRENT_EDGE_STYLE },

  setMyRole: (myRole) => set({ myRole }),
  setDocTitle: (docTitle) => set({ docTitle }),
  setDiagramType: (diagramType) => set({ diagramType }),
  setActiveTool: (activeTool) =>
    set((state) => {
      const canEdit = state.myRole === 'owner' || state.myRole === 'editor';
      const opensStyle =
        activeTool === 'connector' ||
        activeTool === 'line' ||
        activeTool === 'freedraw' ||
        isPlaceableTool(activeTool);
      return {
        activeTool,
        pendingCommentAnchor: null,
        rightPanelTab:
          canEdit && opensStyle && state.rightPanelTab === 'closed'
            ? 'style'
            : state.rightPanelTab,
      };
    }),
  setSelection: (selectedNodeIds, selectedEdgeIds) =>
    set((state) => {
      if (
        sameIds(state.selectedNodeIds, selectedNodeIds) &&
        sameIds(state.selectedEdgeIds, selectedEdgeIds)
      ) {
        return state;
      }
      const hasSel = selectedNodeIds.length > 0 || selectedEdgeIds.length > 0;
      // Auto-switch right panel to style only when panel is closed or already on style
      let nextTab = state.rightPanelTab;
      if (hasSel && state.rightPanelTab === 'closed') {
        nextTab = 'style';
      }
      return { selectedNodeIds, selectedEdgeIds, rightPanelTab: nextTab };
    }),
  setEditingNodeId: (editingNodeId) => set({ editingNodeId }),
  setEditingEdgeId: (editingEdgeId) => set({ editingEdgeId }),
  setRightPanelTab: (rightPanelTab) => set({ rightPanelTab }),
  setCommentFilter: (commentFilter) => set({ commentFilter }),
  setActiveThreadId: (activeThreadId) => set({ activeThreadId }),
  triggerPulseThread: (id) => {
    if (pulseTimer) clearTimeout(pulseTimer);
    set({ pulsingThreadId: id });
    pulseTimer = setTimeout(() => {
      set({ pulsingThreadId: null });
    }, 1600);
  },
  setPendingCommentAnchor: (pendingCommentAnchor) =>
    set({ pendingCommentAnchor }),
  toggleHideCommentPins: () =>
    set((s) => ({ hideCommentPins: !s.hideCommentPins })),
  toggleGridVisible: () => set((s) => ({ gridVisible: !s.gridVisible })),
  toggleSnapToGrid: () => set((s) => ({ snapToGrid: !s.snapToGrid })),
  setFollowingClientId: (followingClientId) => set({ followingClientId }),
  setSyncStatus: (syncStatus, hasUnsynced) =>
    set((s) => ({
      syncStatus,
      hasUnsyncedChanges:
        hasUnsynced !== undefined ? hasUnsynced : s.hasUnsyncedChanges,
    })),
  setUndoState: (canUndo, canRedo) => set({ canUndo, canRedo }),
  setZoom: (zoom) =>
    set((s) => (Math.abs(s.zoom - zoom) < 0.001 ? s : { zoom })),
  setPeers: (peers) => set({ peers }),
  setAlignmentGuides: (alignmentGuides) =>
    set((s) => {
      if (s.alignmentGuides.length === 0 && alignmentGuides.length === 0) {
        return s;
      }
      if (
        s.alignmentGuides.length === alignmentGuides.length &&
        s.alignmentGuides.every(
          (g, idx) =>
            g.orientation === alignmentGuides[idx].orientation &&
            g.pos === alignmentGuides[idx].pos &&
            g.start === alignmentGuides[idx].start &&
            g.end === alignmentGuides[idx].end,
        )
      ) {
        return s;
      }
      return { alignmentGuides };
    }),
  showToast: (msg) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toastMessage: msg });
    toastTimer = setTimeout(() => set({ toastMessage: null }), 2600);
  },
  setPermissionNotice: (permissionNotice) => set({ permissionNotice }),
  setCurrentFill: (currentFill) =>
    set((s) => ({
      currentFill,
      currentNodeStyle: { ...s.currentNodeStyle, fill: currentFill },
    })),
  setCurrentStroke: (currentStroke) =>
    set((s) => ({
      currentStroke,
      currentNodeStyle: { ...s.currentNodeStyle, stroke: currentStroke },
    })),
  patchCurrentNodeStyle: (patch) =>
    set((s) => {
      const currentNodeStyle = { ...s.currentNodeStyle, ...patch };
      return {
        currentNodeStyle,
        currentFill: currentNodeStyle.fill,
        currentStroke: currentNodeStyle.stroke,
      };
    }),
  patchCurrentEdgeStyle: (patch) =>
    set((s) => ({ currentEdgeStyle: { ...s.currentEdgeStyle, ...patch } })),
  resetForDocument: () =>
    set({
      diagramType: 'flowchart',
      activeTool: 'select',
      selectedNodeIds: [],
      selectedEdgeIds: [],
      editingNodeId: null,
      editingEdgeId: null,
      rightPanelTab: 'closed',
      activeThreadId: null,
      pendingCommentAnchor: null,
      followingClientId: null,
      syncStatus: 'syncing',
      hasUnsyncedChanges: false,
      alignmentGuides: [],
      permissionNotice: null,
    }),
}));
