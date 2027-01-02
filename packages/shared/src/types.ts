import type {
  EffectiveRole,
  FlowNodeType,
  LinkPermission,
  MemberRole,
} from './constants.js';
import type { DiagramType } from './diagram-types.js';

export type HandlePosition = 'top' | 'right' | 'bottom' | 'left';
export type EdgeRouteType = 'smoothstep' | 'straight' | 'bezier';
export type ArrowType = 'none' | 'arrowClosed' | 'arrowOpen';
export type LineStyle = 'solid' | 'dashed' | 'dotted';
export type TextAlign = 'left' | 'center' | 'right';
export type FillStyle = 'solid' | 'hachure' | 'crossHatch' | 'none';
export type FontFamily = 'sans' | 'serif' | 'mono' | 'hand';
export type Roughness = 0 | 1 | 2;

export interface Point2D {
  x: number;
  y: number;
}

export interface ImageCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FlowNodeStyle {
  fill: string;
  stroke: string;
  textColor: string;
  strokeWidth: 1 | 1.5 | 2;
  lineStyle: LineStyle;
  textAlign: TextAlign;
  opacity?: number;
  fontFamily?: FontFamily;
  fontSize?: number;
  fillStyle?: FillStyle;
  roughness?: Roughness;
}

export interface FlowNodeModel {
  id: string;
  type: FlowNodeType;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  style: FlowNodeStyle;
  parentId: string | null;
  groupId: string | null;
  zIndex: number;
  hyperlink?: string | null;
  points?: Point2D[];
  imageSrc?: string | null;
  crop?: ImageCrop | null;
  embedUrl?: string | null;
  arrowEnd?: boolean;
}

export interface FlowEdgeModel {
  id: string;
  source: string;
  sourceHandle: HandlePosition;
  target: string;
  targetHandle: HandlePosition;
  routeType: EdgeRouteType;
  lineStyle: LineStyle;
  stroke: string;
  strokeWidth: 1 | 1.5 | 2;
  startArrow: ArrowType;
  endArrow: ArrowType;
  label: string;
  opacity?: number;
  roughness?: Roughness;
}

export interface Actor {
  type: 'user' | 'guest';
  id: string; // userId or guest:<id>
  name: string;
  email?: string | null;
  color: string;
}

export interface DocumentMemberDTO {
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  role: MemberRole;
  invitedAt: string;
}

export interface DocumentSummaryDTO {
  id: string;
  title: string;
  diagramType: DiagramType;
  ownerId: string;
  ownerName: string;
  workspaceType: 'personal' | 'organization';
  workspaceId: string;
  linkToken: string;
  linkPermission: LinkPermission;
  allowGuest: boolean;
  thumbnailSvg: string | null;
  collaboratorCount: number;
  myRole: EffectiveRole;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface DocumentDetailDTO extends DocumentSummaryDTO {
  members: DocumentMemberDTO[];
}

export interface CommentMessageDTO {
  id: string;
  threadId: string;
  authorId: string;
  authorName: string;
  authorColor: string;
  content: string;
  mentions: string[];
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
}

export interface CommentThreadDTO {
  id: string;
  docId: string;
  seqNo: number;
  anchorType: 'node' | 'canvas';
  targetNodeId: string | null;
  anchorX: number;
  anchorY: number;
  status: 'open' | 'resolved';
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  messages: CommentMessageDTO[];
}

export interface VersionSnapshotDTO {
  id: string;
  docId: string;
  label: string;
  isAuto: boolean;
  createdBy: string | null;
  createdByName: string;
  createdAt: string;
}

export interface DiagramJsonPayload {
  schemaVersion: 1 | 2 | 3;
  title: string;
  diagramType?: DiagramType;
  nodes: FlowNodeModel[];
  edges: FlowEdgeModel[];
}

export interface ExportOptions {
  scope: 'all' | 'selection';
  selectedNodeIds?: string[];
  background: 'white' | 'transparent';
  padding?: number;
  scale?: 1 | 2;
  thumbnailMode?: boolean;
}

export type RoomStatelessEvent =
  | { type: 'comment.thread_created'; thread: CommentThreadDTO }
  | { type: 'comment.message_created'; threadId: string; message: CommentMessageDTO }
  | { type: 'comment.message_updated'; threadId: string; message: CommentMessageDTO }
  | { type: 'comment.message_deleted'; threadId: string; messageId: string; threadRemoved: boolean }
  | {
      type: 'comment.thread_status_changed';
      threadId: string;
      status: 'open' | 'resolved';
      resolvedBy: string | null;
      resolvedAt: string | null;
    }
  | { type: 'document.renamed'; title: string }
  | { type: 'permission.changed'; role: EffectiveRole }
  | { type: 'permission.revoked' };
