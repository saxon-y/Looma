import React, { useMemo } from 'react';
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ArrowDownToLine,
  ArrowUpToLine,
  Check,
  Eye,
  EyeOff,
  Group,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  hasMinRole,
  NODE_PALETTE,
  type ArrowType,
  type CommentThreadDTO,
  type EdgeRouteType,
} from '@looma/shared';
import type { YjsDocumentApi } from '../collab/useYjsDocument';
import { computeThreadPinPosition } from '../canvas/Overlays';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/useAuthStore';
import { useCommentStore } from '../stores/useCommentStore';
import { useEditorStore } from '../stores/useEditorStore';

interface RightDrawerProps {
  shareToken: string | null;
  yjs: YjsDocumentApi;
  onFocusThread: (thread: CommentThreadDTO) => void;
  onNeedGuestName: () => void;
}

const EDGE_COLORS = ['#4B5563', '#1F2937', '#2563EB', '#059669', '#D97706', '#DC2626'];

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return new Date(iso).toLocaleDateString('zh-CN');
}

export function RightDrawer({
  shareToken,
  yjs,
  onFocusThread,
  onNeedGuestName,
}: RightDrawerProps) {
  const actor = useAuthStore((s) => s.actor);
  const myRole = useEditorStore((s) => s.myRole);
  const rightPanelTab = useEditorStore((s) => s.rightPanelTab);
  const setRightPanelTab = useEditorStore((s) => s.setRightPanelTab);
  const selectedNodeIds = useEditorStore((s) => s.selectedNodeIds);
  const selectedEdgeIds = useEditorStore((s) => s.selectedEdgeIds);
  const commentFilter = useEditorStore((s) => s.commentFilter);
  const setCommentFilter = useEditorStore((s) => s.setCommentFilter);
  const hideCommentPins = useEditorStore((s) => s.hideCommentPins);
  const toggleHideCommentPins = useEditorStore((s) => s.toggleHideCommentPins);
  const activeThreadId = useEditorStore((s) => s.activeThreadId);
  const showToast = useEditorStore((s) => s.showToast);

  const threads = useCommentStore((s) => s.threads);
  const updateStatus = useCommentStore((s) => s.updateStatus);

  const canEdit = hasMinRole(myRole, 'editor');
  const canComment = hasMinRole(myRole, 'commenter');

  const nodeMap = useMemo(
    () => new Map(yjs.nodes.map((n) => [n.id, n])),
    [yjs.nodes],
  );

  const selectedNodes = useMemo(
    () => yjs.nodes.filter((n) => selectedNodeIds.includes(n.id)),
    [yjs.nodes, selectedNodeIds],
  );
  const selectedEdges = useMemo(
    () => yjs.edges.filter((e) => selectedEdgeIds.includes(e.id)),
    [yjs.edges, selectedEdgeIds],
  );

  const filteredThreads = useMemo(() => {
    return threads.filter((t) => {
      if (commentFilter === 'open') return t.status === 'open';
      if (commentFilter === 'resolved') return t.status === 'resolved';
      if (!actor) return false;
      return t.messages.some(
        (m) => m.authorId === actor.id || m.mentions.includes(actor.id),
      );
    });
  }, [threads, commentFilter, actor]);

  if (rightPanelTab === 'closed') return null;

  const firstNode = selectedNodes[0];
  const firstEdge = selectedEdges[0];

  return (
    <aside className="w-[296px] h-full bg-white border-l border-[#E5E7EB] flex flex-col shrink-0 z-20">
      {/* Drawer Tab Header */}
      <div className="h-10 px-3 border-b border-[#E5E7EB] flex items-center justify-between">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setRightPanelTab('style')}
            className={`px-2.5 py-1 rounded text-[12.5px] font-medium transition ${
              rightPanelTab === 'style'
                ? 'bg-[#EFF6FF] text-[#2563EB]'
                : 'text-[#6B7280] hover:text-[#1F2937]'
            }`}
          >
            样式
          </button>
          <button
            type="button"
            onClick={() => setRightPanelTab('comments')}
            className={`px-2.5 py-1 rounded text-[12.5px] font-medium transition ${
              rightPanelTab === 'comments'
                ? 'bg-[#EFF6FF] text-[#2563EB]'
                : 'text-[#6B7280] hover:text-[#1F2937]'
            }`}
          >
            评论 ({threads.filter((t) => t.status === 'open').length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setRightPanelTab('closed')}
          className="p-1 rounded text-[#9CA3AF] hover:text-[#4B5563] hover:bg-[#F3F4F6]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Style Panel */}
      {rightPanelTab === 'style' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-5 text-[12.5px]">
          {!canEdit && (
            <p className="text-[12px] text-[#9CA3AF] bg-[#F9FAFB] border border-[#F3F4F6] rounded-md p-2.5">
              当前权限不可修改图元样式
            </p>
          )}

          {firstNode && (
            <>
              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-2">
                  配色预设（低饱和朴素色板）
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {NODE_PALETTE.map((preset) => {
                    const active =
                      firstNode.style.fill === preset.fill &&
                      firstNode.style.stroke === preset.stroke;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={!canEdit}
                        title={preset.name}
                        onClick={() =>
                          yjs.updateNodesStyle(selectedNodeIds, {
                            fill: preset.fill,
                            stroke: preset.stroke,
                            textColor: preset.textColor,
                          })
                        }
                        className={`w-8 h-8 rounded-lg border-2 transition ${
                          active
                            ? 'ring-2 ring-[#2563EB] ring-offset-1'
                            : 'hover:scale-105'
                        }`}
                        style={{
                          background: preset.fill,
                          borderColor: preset.stroke,
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                    描边粗细
                  </div>
                  <div className="flex gap-1">
                    {([1, 1.5, 2] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          yjs.updateNodesStyle(selectedNodeIds, { strokeWidth: w })
                        }
                        className={`flex-1 h-7 rounded border text-[11.5px] ${
                          firstNode.style.strokeWidth === w
                            ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                            : 'border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB]'
                        }`}
                      >
                        {w}px
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                    边框线型
                  </div>
                  <div className="flex gap-1">
                    {(['solid', 'dashed'] as const).map((ls) => (
                      <button
                        key={ls}
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          yjs.updateNodesStyle(selectedNodeIds, { lineStyle: ls })
                        }
                        className={`flex-1 h-7 rounded border text-[11.5px] ${
                          firstNode.style.lineStyle === ls
                            ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                            : 'border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB]'
                        }`}
                      >
                        {ls === 'solid' ? '实线' : '虚线'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                  文字对齐
                </div>
                <div className="flex gap-1">
                  {(
                    [
                      { id: 'left', icon: <AlignLeft className="w-3.5 h-3.5" /> },
                      {
                        id: 'center',
                        icon: <AlignCenter className="w-3.5 h-3.5" />,
                      },
                      {
                        id: 'right',
                        icon: <AlignRight className="w-3.5 h-3.5" />,
                      },
                    ] as const
                  ).map((al) => (
                    <button
                      key={al.id}
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        yjs.updateNodesStyle(selectedNodeIds, {
                          textAlign: al.id,
                        })
                      }
                      className={`flex-1 h-7 rounded border flex items-center justify-center ${
                        firstNode.style.textAlign === al.id
                          ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                          : 'border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB]'
                      }`}
                    >
                      {al.icon}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                  层级顺序
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => yjs.reorderLayer(selectedNodeIds, 'front')}
                    className="flex-1 h-7 rounded border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] flex items-center justify-center gap-1 text-[11.5px]"
                  >
                    <ArrowUpToLine className="w-3.5 h-3.5" />
                    置于顶层
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => yjs.reorderLayer(selectedNodeIds, 'back')}
                    className="flex-1 h-7 rounded border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] flex items-center justify-center gap-1 text-[11.5px]"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5" />
                    置于底层
                  </button>
                </div>
              </div>

              {selectedNodes.length >= 2 && (
                <div className="pt-3 border-t border-[#F3F4F6] space-y-3">
                  <div className="text-[11.5px] font-medium text-[#6B7280]">
                    多选排版（已选 {selectedNodes.length} 个节点）
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {(
                      [
                        { m: 'left', t: '左对齐', i: <AlignStartVertical className="w-3.5 h-3.5" /> },
                        { m: 'centerH', t: '水平居中', i: <AlignCenterVertical className="w-3.5 h-3.5" /> },
                        { m: 'right', t: '右对齐', i: <AlignEndVertical className="w-3.5 h-3.5" /> },
                        { m: 'top', t: '顶对齐', i: <AlignStartHorizontal className="w-3.5 h-3.5" /> },
                        { m: 'centerV', t: '垂直居中', i: <AlignCenterHorizontal className="w-3.5 h-3.5" /> },
                        { m: 'bottom', t: '底对齐', i: <AlignEndHorizontal className="w-3.5 h-3.5" /> },
                      ] as const
                    ).map((btn) => (
                      <button
                        key={btn.m}
                        type="button"
                        disabled={!canEdit}
                        title={btn.t}
                        onClick={() => yjs.alignNodes(selectedNodeIds, btn.m)}
                        className="h-7 rounded border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] flex items-center justify-center"
                      >
                        {btn.i}
                      </button>
                    ))}
                  </div>

                  {selectedNodes.length >= 3 && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          yjs.distributeNodes(selectedNodeIds, 'horizontal')
                        }
                        className="flex-1 h-7 rounded border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] flex items-center justify-center gap-1 text-[11.5px]"
                      >
                        <AlignHorizontalSpaceAround className="w-3.5 h-3.5" />
                        水平等距
                      </button>
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          yjs.distributeNodes(selectedNodeIds, 'vertical')
                        }
                        className="flex-1 h-7 rounded border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] flex items-center justify-center gap-1 text-[11.5px]"
                      >
                        <AlignVerticalSpaceAround className="w-3.5 h-3.5" />
                        垂直等距
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => yjs.toggleGroupNodes(selectedNodeIds)}
                    className="w-full h-7 rounded border border-[#E5E7EB] text-[#374151] hover:bg-[#F9FAFB] flex items-center justify-center gap-1.5 text-[11.5px]"
                  >
                    <Group className="w-3.5 h-3.5" />
                    编组 / 取消编组
                  </button>
                </div>
              )}
            </>
          )}

          {firstEdge && (
            <div className={firstNode ? 'pt-4 border-t border-[#E5E7EB] space-y-4' : 'space-y-4'}>
              <div className="text-[12px] font-semibold text-[#1F2937]">
                连线样式
              </div>

              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                  分支标签文字
                </div>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={firstEdge.label}
                  placeholder="如：是 / 否 / 通过"
                  onChange={(e) => yjs.updateEdgeLabel(firstEdge.id, e.target.value)}
                  className="w-full h-8 px-2.5 rounded-md border border-[#E5E7EB] focus:border-[#2563EB] outline-none text-[12.5px]"
                />
              </div>

              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                  路由方式
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'smoothstep', label: '正交折线' },
                      { id: 'straight', label: '直线' },
                      { id: 'bezier', label: '平滑曲线' },
                    ] as Array<{ id: EdgeRouteType; label: string }>
                  ).map((rt) => (
                    <button
                      key={rt.id}
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        yjs.updateEdgesProps(selectedEdgeIds, { routeType: rt.id })
                      }
                      className={`h-7 rounded border text-[11.5px] ${
                        firstEdge.routeType === rt.id
                          ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                          : 'border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB]'
                      }`}
                    >
                      {rt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                    线型
                  </div>
                  <div className="flex gap-1">
                    {(['solid', 'dashed'] as const).map((ls) => (
                      <button
                        key={ls}
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          yjs.updateEdgesProps(selectedEdgeIds, { lineStyle: ls })
                        }
                        className={`flex-1 h-7 rounded border text-[11.5px] ${
                          firstEdge.lineStyle === ls
                            ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                            : 'border-[#E5E7EB] text-[#4B5563]'
                        }`}
                      >
                        {ls === 'solid' ? '实线' : '虚线'}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                    线宽
                  </div>
                  <div className="flex gap-1">
                    {([1, 1.5, 2] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          yjs.updateEdgesProps(selectedEdgeIds, { strokeWidth: w })
                        }
                        className={`flex-1 h-7 rounded border text-[11.5px] ${
                          firstEdge.strokeWidth === w
                            ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                            : 'border-[#E5E7EB] text-[#4B5563]'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="text-[11.5px] font-medium text-[#6B7280] mb-1">
                    起点箭头
                  </div>
                  <select
                    disabled={!canEdit}
                    value={firstEdge.startArrow}
                    onChange={(e) =>
                      yjs.updateEdgesProps(selectedEdgeIds, {
                        startArrow: e.target.value as ArrowType,
                      })
                    }
                    className="w-full h-7 px-1.5 rounded border border-[#E5E7EB] text-[12px] bg-white"
                  >
                    <option value="none">无</option>
                    <option value="arrowClosed">实心箭头</option>
                    <option value="arrowOpen">空心箭头</option>
                  </select>
                </div>
                <div>
                  <div className="text-[11.5px] font-medium text-[#6B7280] mb-1">
                    终点箭头
                  </div>
                  <select
                    disabled={!canEdit}
                    value={firstEdge.endArrow}
                    onChange={(e) =>
                      yjs.updateEdgesProps(selectedEdgeIds, {
                        endArrow: e.target.value as ArrowType,
                      })
                    }
                    className="w-full h-7 px-1.5 rounded border border-[#E5E7EB] text-[12px] bg-white"
                  >
                    <option value="none">无</option>
                    <option value="arrowClosed">实心箭头</option>
                    <option value="arrowOpen">空心箭头</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                  线条颜色
                </div>
                <div className="flex items-center gap-2">
                  {EDGE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        yjs.updateEdgesProps(selectedEdgeIds, { stroke: c })
                      }
                      className={`w-6 h-6 rounded-full border ${
                        firstEdge.stroke === c
                          ? 'ring-2 ring-[#2563EB] ring-offset-1'
                          : 'border-black/10'
                      }`}
                      style={{ background: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {!firstNode && !firstEdge && (
            <div className="py-12 text-center text-[#9CA3AF] text-[12.5px]">
              在画布上选中节点或连线后，即可在此调整样式与排版。
            </div>
          )}
        </div>
      )}

      {/* Comments Panel */}
      {rightPanelTab === 'comments' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-3 py-2 border-b border-[#F3F4F6] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 text-[11.5px]">
              {(
                [
                  { id: 'open', label: '未解决' },
                  { id: 'resolved', label: '已解决' },
                  { id: 'mine', label: '与我相关' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCommentFilter(f.id)}
                  className={`px-2 py-0.5 rounded-full transition ${
                    commentFilter === f.id
                      ? 'bg-[#1F2937] text-white'
                      : 'text-[#6B7280] hover:bg-[#F3F4F6]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleHideCommentPins}
              title={hideCommentPins ? '显示画布评论图钉' : '暂时隐藏画布评论图钉'}
              className="p-1 rounded text-[#6B7280] hover:bg-[#F3F4F6]"
            >
              {hideCommentPins ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {filteredThreads.length === 0 ? (
              <div className="py-12 text-center text-[#9CA3AF] text-[12.5px]">
                {commentFilter === 'open'
                  ? '暂无未解决评论，按 C 键在画布或节点上添加评论'
                  : '当前筛选下没有评论记录'}
              </div>
            ) : (
              filteredThreads.map((t) => {
                const pos = computeThreadPinPosition(t, nodeMap);
                const firstMsg = t.messages[0];
                const isActive = activeThreadId === t.id;
                return (
                  <div
                    key={t.id}
                    onClick={() => onFocusThread(t)}
                    className={`p-3 rounded-lg border transition cursor-pointer ${
                      isActive
                        ? 'border-[#2563EB] bg-[#F8FAFF]'
                        : 'border-[#E5E7EB] hover:border-[#CBD5E1] bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span
                        className={`text-[11px] px-1.5 py-0.5 rounded font-medium truncate ${
                          pos.orphaned
                            ? 'bg-[#F3F4F6] text-[#6B7280]'
                            : t.anchorType === 'node'
                              ? 'bg-[#EFF6FF] text-[#2563EB]'
                              : 'bg-[#FEF3C7] text-[#B45309]'
                        }`}
                      >
                        #{t.seqNo}{' '}
                        {pos.orphaned
                          ? '关联节点已删除'
                          : pos.nodeLabel
                            ? pos.nodeLabel
                            : '画布评论'}
                      </span>

                      {canComment && (
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            if (!actor) {
                              onNeedGuestName();
                              return;
                            }
                            const nextStatus =
                              t.status === 'open' ? 'resolved' : 'open';
                            const res = await api.setCommentThreadStatus(
                              t.id,
                              nextStatus,
                              shareToken,
                            );
                            updateStatus(
                              t.id,
                              res.status,
                              res.resolvedBy,
                              res.resolvedAt,
                            );
                            showToast(
                              nextStatus === 'resolved'
                                ? `评论 #${t.seqNo} 已解决`
                                : `评论 #${t.seqNo} 已重新打开`,
                            );
                          }}
                          className="text-[11px] text-[#6B7280] hover:text-[#2563EB] flex items-center gap-0.5 shrink-0"
                        >
                          {t.status === 'open' ? (
                            <>
                              <Check className="w-3 h-3" /> 解决
                            </>
                          ) : (
                            <>
                              <RotateCcw className="w-3 h-3" /> 重开
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {firstMsg && (
                      <>
                        <div className="flex items-center gap-1.5 text-[11.5px] text-[#6B7280] mb-1">
                          <span
                            className="w-4 h-4 rounded-full text-[9.5px] text-white flex items-center justify-center shrink-0"
                            style={{ background: firstMsg.authorColor }}
                          >
                            {firstMsg.authorName.slice(0, 1)}
                          </span>
                          <span className="font-medium text-[#1F2937] truncate">
                            {firstMsg.authorName}
                          </span>
                          <span className="ml-auto text-[11px] text-[#9CA3AF] shrink-0">
                            {formatRelativeTime(firstMsg.createdAt)}
                          </span>
                        </div>
                        <p className="text-[12.5px] text-[#374151] leading-[1.45] line-clamp-3">
                          {firstMsg.content}
                        </p>
                      </>
                    )}

                    {t.messages.length > 1 && (
                      <div className="mt-1.5 text-[11px] text-[#6B7280]">
                        共 {t.messages.length - 1} 条回复
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
