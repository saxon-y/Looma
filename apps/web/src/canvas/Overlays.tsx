import React, { useEffect, useMemo, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { ViewportPortal } from '@xyflow/react';
import { Check, Pencil, Send, Trash2, X } from 'lucide-react';
import {
  hasMinRole,
  type CommentThreadDTO,
  type DocumentMemberDTO,
  type FlowNodeModel,
} from '@looma/shared';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/useAuthStore';
import { useCommentStore } from '../stores/useCommentStore';
import { useEditorStore } from '../stores/useEditorStore';

export function AlignmentGuidesOverlay() {
  const guides = useEditorStore((s) => s.alignmentGuides);
  if (guides.length === 0) return null;

  return (
    <ViewportPortal>
      <svg
        className="pointer-events-none overflow-visible"
        style={{ position: 'absolute', left: 0, top: 0, width: 1, height: 1, zIndex: 40 }}
      >
        {guides.map((g, i) =>
          g.orientation === 'v' ? (
            <line
              key={i}
              x1={g.pos}
              y1={g.start}
              x2={g.pos}
              y2={g.end}
              stroke="#2563EB"
              strokeWidth={1}
              strokeDasharray="4 3"
            />
          ) : (
            <line
              key={i}
              x1={g.start}
              y1={g.pos}
              x2={g.end}
              y2={g.pos}
              stroke="#2563EB"
              strokeWidth={1}
              strokeDasharray="4 3"
            />
          ),
        )}
      </svg>
    </ViewportPortal>
  );
}

export function LaserTrailsOverlay() {
  const peers = useEditorStore((s) => s.peers);
  return (
    <ViewportPortal>
      <svg
        className="pointer-events-none overflow-visible"
        style={{ position: 'absolute', left: 0, top: 0, width: 1, height: 1, zIndex: 46 }}
      >
        {peers.map((peer) => {
          if (!peer.laser || peer.laser.length < 2) return null;
          const d = peer.laser
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
            .join(' ');
          return (
            <path
              key={peer.clientId}
              d={d}
              fill="none"
              stroke={peer.color}
              strokeWidth={3}
              strokeLinecap="round"
              opacity={0.85}
            />
          );
        })}
      </svg>
    </ViewportPortal>
  );
}

export function RemoteCursorsOverlay() {
  const peers = useEditorStore((s) => s.peers);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 2000);
    return () => clearInterval(timer);
  }, []);

  return (
    <ViewportPortal>
      <div className="pointer-events-none" style={{ position: 'absolute', inset: 0, zIndex: 45 }}>
        {peers.map((peer) => {
          if (!peer.cursor) return null;
          const idleMs = now - peer.cursor.lastMovedAt;
          const faded = idleMs > 10_000;
          return (
            <div
              key={peer.clientId}
              style={{
                position: 'absolute',
                transform: `translate(${peer.cursor.x}px, ${peer.cursor.y}px)`,
                opacity: faded ? 0 : 1,
                transition: 'transform 60ms linear, opacity 400ms ease',
              }}
            >
              <svg width="16" height="18" viewBox="0 0 16 18" className="drop-shadow-xs">
                <path
                  d="M1 1 L5.5 16 L8.8 10.5 L15 9 Z"
                  fill={peer.color}
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                />
              </svg>
              <div
                className="ml-3 -mt-1 px-1.5 py-0.5 rounded text-[11px] font-medium text-white whitespace-nowrap shadow-xs"
                style={{ background: peer.color }}
              >
                {peer.name}
              </div>
            </div>
          );
        })}
      </div>
    </ViewportPortal>
  );
}

function getAbsoluteNodeRect(
  nodeId: string,
  nodeMap: Map<string, FlowNodeModel>,
): { x: number; y: number; width: number; height: number; text: string } | null {
  const node = nodeMap.get(nodeId);
  if (!node) return null;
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
  return { x, y, width: node.width, height: node.height, text: node.text };
}

export function computeThreadPinPosition(
  thread: CommentThreadDTO,
  nodeMap: Map<string, FlowNodeModel>,
): { x: number; y: number; orphaned: boolean; nodeLabel: string | null } {
  if (thread.anchorType === 'node' && thread.targetNodeId) {
    const rect = getAbsoluteNodeRect(thread.targetNodeId, nodeMap);
    if (!rect) {
      return {
        x: thread.anchorX,
        y: thread.anchorY,
        orphaned: true,
        nodeLabel: null,
      };
    }
    return {
      x: rect.x + rect.width - 4,
      y: rect.y - 4,
      orphaned: false,
      nodeLabel: rect.text || i18n.t('canvas.unnamedNode'),
    };
  }
  return {
    x: thread.anchorX,
    y: thread.anchorY,
    orphaned: false,
    nodeLabel: null,
  };
}

interface MentionCandidate {
  id: string;
  name: string;
  color: string;
}

export function CommentInputWithMentions(props: {
  placeholder: string;
  candidates: MentionCandidate[];
  onSubmit: (content: string, mentions: string[]) => Promise<void>;
  autoFocus?: boolean;
}) {
  const { placeholder, candidates, onSubmit, autoFocus } = props;
  const [text, setText] = useState('');
  const [mentions, setMentions] = useState<string[]>([]);
  const [showPicker, setShowPicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSend = async () => {
    const clean = text.trim();
    if (!clean || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(clean, Array.from(new Set(mentions)));
      setText('');
      setMentions([]);
      setShowPicker(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative">
      {showPicker && candidates.length > 0 && (
        <div className="absolute bottom-full left-0 mb-1 w-48 max-h-36 overflow-y-auto bg-white border border-[#E5E7EB] rounded-lg shadow-md py-1 z-50">
          {candidates.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setText((prev) => `${prev.replace(/@[^@\s]*$/, '')}@${c.name} `);
                setMentions((prev) => [...prev, c.id]);
                setShowPicker(false);
              }}
              className="w-full px-2.5 py-1.5 text-left text-[12px] hover:bg-[#F3F4F6] flex items-center gap-2"
            >
              <span
                className="w-4 h-4 rounded-full text-[10px] text-white flex items-center justify-center shrink-0"
                style={{ background: c.color }}
              >
                {c.name.slice(0, 1)}
              </span>
              <span className="truncate text-[#1F2937]">{c.name}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex items-end gap-1.5 border border-[#E5E7EB] focus-within:border-[#2563EB] rounded-md bg-white px-2 py-1.5">
        <textarea
          rows={1}
          value={text}
          autoFocus={autoFocus}
          placeholder={placeholder}
          onChange={(e) => {
            const val = e.target.value;
            setText(val);
            setShowPicker(/@[^@\s]*$/.test(val));
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
            e.stopPropagation();
          }}
          className="flex-1 resize-none text-[12.5px] leading-[1.45] text-[#1F2937] placeholder:text-[#9CA3AF] outline-none bg-transparent max-h-24"
        />
        <button
          type="button"
          disabled={!text.trim() || submitting}
          onClick={() => void handleSend()}
          className="w-6 h-6 rounded bg-[#2563EB] text-white disabled:opacity-40 flex items-center justify-center shrink-0 hover:bg-[#1D4ED8] transition"
        >
          <Send className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

export function CommentPinsLayer(props: {
  docId: string;
  shareToken: string | null;
  nodes: FlowNodeModel[];
  members: DocumentMemberDTO[];
  onNeedGuestName: () => void;
}) {
  const { t } = useTranslation();
  const { docId, shareToken, nodes, members, onNeedGuestName } = props;
  const threads = useCommentStore((s) => s.threads);
  const upsertThread = useCommentStore((s) => s.upsertThread);
  const addMessage = useCommentStore((s) => s.addMessage);
  const updateMessage = useCommentStore((s) => s.updateMessage);
  const removeMessage = useCommentStore((s) => s.removeMessage);
  const updateStatus = useCommentStore((s) => s.updateStatus);

  const actor = useAuthStore((s) => s.actor);
  const myRole = useEditorStore((s) => s.myRole);
  const hideCommentPins = useEditorStore((s) => s.hideCommentPins);
  const activeThreadId = useEditorStore((s) => s.activeThreadId);
  const setActiveThreadId = useEditorStore((s) => s.setActiveThreadId);
  const pulsingThreadId = useEditorStore((s) => s.pulsingThreadId);
  const pendingAnchor = useEditorStore((s) => s.pendingCommentAnchor);
  const setPendingAnchor = useEditorStore((s) => s.setPendingCommentAnchor);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const showToast = useEditorStore((s) => s.showToast);
  const peers = useEditorStore((s) => s.peers);

  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  const canComment = hasMinRole(myRole, 'commenter');

  const nodeMap = useMemo(
    () => new Map(nodes.map((n) => [n.id, n])),
    [nodes],
  );

  const mentionCandidates = useMemo(() => {
    const map = new Map<string, MentionCandidate>();
    for (const m of members) {
      map.set(m.userId, { id: m.userId, name: m.name, color: m.avatarColor });
    }
    for (const p of peers) {
      map.set(p.actorId, { id: p.actorId, name: p.name, color: p.color });
    }
    return Array.from(map.values());
  }, [members, peers]);

  if (hideCommentPins && !pendingAnchor) return null;

  const visibleThreads = threads.filter((t) => {
    if (t.status !== 'open') return false;
    const pos = computeThreadPinPosition(t, nodeMap);
    return !pos.orphaned;
  });

  return (
    <ViewportPortal>
      <div style={{ position: 'absolute', inset: 0, zIndex: 42, pointerEvents: 'none' }}>
        {!hideCommentPins &&
          visibleThreads.map((thread) => {
            const pos = computeThreadPinPosition(thread, nodeMap);
            const isOpen = activeThreadId === thread.id;
            const isPulsing = pulsingThreadId === thread.id;
            const pinBg =
              thread.anchorType === 'node' ? '#2563EB' : '#D97706';

            return (
              <div
                key={thread.id}
                style={{
                  position: 'absolute',
                  left: pos.x,
                  top: pos.y,
                  transform: 'translate(-50%, -50%)',
                  pointerEvents: 'auto',
                }}
                className={isPulsing ? 'looma-pin-pulse rounded-full' : ''}
              >
                <Popover.Root
                  open={isOpen}
                  onOpenChange={(open) =>
                    setActiveThreadId(open ? thread.id : null)
                  }
                >
                  <Popover.Trigger asChild>
                    <button
                      type="button"
                      onClick={(e) => e.stopPropagation()}
                      className="nodrag nopan w-6 h-6 rounded-full text-white text-[11px] font-semibold flex items-center justify-center border-2 border-white shadow-sm hover:scale-110 transition cursor-pointer"
                      style={{ background: pinBg }}
                      title={`#${thread.seqNo} ${thread.messages[0]?.content.slice(0, 30) || t('comments.fallback')}`}
                    >
                      {thread.seqNo}
                    </button>
                  </Popover.Trigger>

                  <Popover.Portal>
                    <Popover.Content
                      side="right"
                      align="start"
                      sideOffset={10}
                      collisionPadding={16}
                      onOpenAutoFocus={(e) => e.preventDefault()}
                      className="w-[288px] bg-white border border-[#E5E7EB] rounded-xl shadow-[0_6px_24px_rgba(0,0,0,0.09)] p-3 z-50"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#F3F4F6]">
                        <span
                          className={`text-[11px] px-1.5 py-0.5 rounded font-medium truncate ${
                            thread.anchorType === 'node'
                              ? 'bg-[#EFF6FF] text-[#2563EB]'
                              : 'bg-[#FEF3C7] text-[#B45309]'
                          }`}
                        >
                          #{thread.seqNo}{' '}
                          {pos.nodeLabel
                            ? t('comments.nodePrefix', { label: pos.nodeLabel })
                            : t('comments.canvasArea')}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {canComment && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!actor) {
                                  onNeedGuestName();
                                  return;
                                }
                                const res = await api.setCommentThreadStatus(
                                  thread.id,
                                  'resolved',
                                  shareToken,
                                );
                                updateStatus(
                                  thread.id,
                                  res.status,
                                  res.resolvedBy,
                                  res.resolvedAt,
                                );
                                setActiveThreadId(null);
                                showToast(t('comments.markedResolved', { seq: thread.seqNo }));
                              }}
                              className="text-[11px] px-1.5 py-0.5 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-[#059669] hover:bg-[#D1FAE5] flex items-center gap-0.5"
                            >
                              <Check className="w-3 h-3" />
                              {t('comments.resolve')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setActiveThreadId(null)}
                            className="p-0.5 text-[#9CA3AF] hover:text-[#4B5563]"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2.5 max-h-56 overflow-y-auto pr-0.5 mb-2.5">
                        {thread.messages.map((m) => {
                          const isOwn = actor?.id === m.authorId;
                          const canDel = isOwn || myRole === 'owner';
                          return (
                            <div key={m.id} className="group/msg text-[12.5px]">
                              <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className="w-4 h-4 rounded-full text-[9.5px] text-white flex items-center justify-center shrink-0"
                                    style={{ background: m.authorColor }}
                                  >
                                    {m.authorName.slice(0, 1)}
                                  </span>
                                  <span className="font-semibold text-[#111827] truncate">
                                    {m.authorName}
                                  </span>
                                  {m.editedAt && (
                                    <span className="text-[10px] text-[#9CA3AF]">
                                      {t('comments.edited')}
                                    </span>
                                  )}
                                </div>
                                {(isOwn || canDel) && (
                                  <div className="flex items-center gap-1 opacity-0 group-hover/msg:opacity-100 transition">
                                    {isOwn && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingMsgId(m.id);
                                          setEditingText(m.content);
                                        }}
                                        className="text-[#9CA3AF] hover:text-[#2563EB]"
                                      >
                                        <Pencil className="w-3 h-3" />
                                      </button>
                                    )}
                                    {canDel && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const r = await api.deleteCommentMessage(
                                            m.id,
                                            shareToken,
                                          );
                                          removeMessage(
                                            thread.id,
                                            m.id,
                                            r.threadRemoved,
                                          );
                                          if (r.threadRemoved) {
                                            setActiveThreadId(null);
                                          }
                                        }}
                                        className="text-[#9CA3AF] hover:text-[#DC2626]"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>

                              {editingMsgId === m.id ? (
                                <div className="mt-1 flex gap-1">
                                  <input
                                    type="text"
                                    value={editingText}
                                    autoFocus
                                    onChange={(e) => setEditingText(e.target.value)}
                                    onKeyDown={async (e) => {
                                      if (e.key === 'Enter' && editingText.trim()) {
                                        const updated = await api.editCommentMessage(
                                          m.id,
                                          { content: editingText.trim() },
                                        );
                                        updateMessage(thread.id, updated);
                                        setEditingMsgId(null);
                                      } else if (e.key === 'Escape') {
                                        setEditingMsgId(null);
                                      }
                                      e.stopPropagation();
                                    }}
                                    className="flex-1 text-[12px] border border-[#2563EB] rounded px-1.5 py-0.5 outline-none"
                                  />
                                </div>
                              ) : (
                                <p className="mt-1 pl-5 text-[#374151] leading-[1.5] whitespace-pre-wrap break-words">
                                  {m.content}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {canComment ? (
                        <CommentInputWithMentions
                          placeholder={t('comments.replyPlaceholder')}
                          candidates={mentionCandidates}
                          onSubmit={async (content, mentions) => {
                            if (!actor) {
                              onNeedGuestName();
                              return;
                            }
                            const msg = await api.replyComment(
                              thread.id,
                              { content, mentions },
                              shareToken,
                            );
                            addMessage(thread.id, msg);
                          }}
                        />
                      ) : (
                        <p className="text-[11px] text-[#9CA3AF] text-center py-1">
                          {t('comments.viewOnly')}
                        </p>
                      )}
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>
              </div>
            );
          })}

        {/* Pending new comment composer pin */}
        {pendingAnchor && (
          <div
            style={{
              position: 'absolute',
              left: pendingAnchor.anchorX,
              top: pendingAnchor.anchorY,
              transform: 'translate(-50%, -50%)',
              pointerEvents: 'auto',
            }}
          >
            <Popover.Root
              open
              onOpenChange={(open) => {
                if (!open) setPendingAnchor(null);
              }}
            >
              <Popover.Trigger asChild>
                <div className="w-6 h-6 rounded-full bg-[#2563EB] text-white text-[12px] font-bold flex items-center justify-center border-2 border-white shadow-md">
                  +
                </div>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  side="right"
                  align="start"
                  sideOffset={10}
                  collisionPadding={16}
                  className="w-[280px] bg-white border border-[#E5E7EB] rounded-xl shadow-[0_6px_24px_rgba(0,0,0,0.09)] p-3 z-50"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[12px] font-medium text-[#1F2937]">
                      {pendingAnchor.anchorType === 'node'
                        ? t('comments.addNode')
                        : t('comments.addCanvas')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingAnchor(null)}
                      className="text-[#9CA3AF] hover:text-[#4B5563]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <CommentInputWithMentions
                    autoFocus
                    placeholder={t('comments.composePlaceholder')}
                    candidates={mentionCandidates}
                    onSubmit={async (content, mentions) => {
                      if (!actor) {
                        onNeedGuestName();
                        return;
                      }
                      const created = await api.createCommentThread(
                        docId,
                        {
                          anchorType: pendingAnchor.anchorType,
                          targetNodeId: pendingAnchor.targetNodeId,
                          anchorX: pendingAnchor.anchorX,
                          anchorY: pendingAnchor.anchorY,
                          content,
                          mentions,
                        },
                        shareToken,
                      );
                      upsertThread(created);
                      setPendingAnchor(null);
                      setActiveThreadId(created.id);
                      setActiveTool('select');
                      showToast(t('comments.added', { seq: created.seqNo }));
                    }}
                  />
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </div>
        )}
      </div>
    </ViewportPortal>
  );
}
