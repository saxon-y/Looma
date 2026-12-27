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
  type FlowNodeStyle,
} from '@looma/shared';
import { useTranslation } from 'react-i18next';
import { formatRelativeTime } from '../i18n/format';
import type { YjsDocumentApi } from '../collab/useYjsDocument';
import { computeThreadPinPosition } from '../canvas/Overlays';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/useAuthStore';
import { useCommentStore } from '../stores/useCommentStore';
import { useEditorStore } from '../stores/useEditorStore';
import { UnderlineTabs } from './UnderlineTabs';

interface RightDrawerProps {
  shareToken: string | null;
  yjs: YjsDocumentApi;
  onFocusThread: (thread: CommentThreadDTO) => void;
  onNeedGuestName: () => void;
}

const EDGE_COLORS = ['#4B5563', '#1F2937', '#2563EB', '#059669', '#D97706', '#DC2626'];

export function RightDrawer({
  shareToken,
  yjs,
  onFocusThread,
  onNeedGuestName,
}: RightDrawerProps) {
  const { t } = useTranslation();
  const actor = useAuthStore((s) => s.actor);
  const myRole = useEditorStore((s) => s.myRole);
  const rightPanelTab = useEditorStore((s) => s.rightPanelTab);
  const setRightPanelTab = useEditorStore((s) => s.setRightPanelTab);
  const selectedNodeIds = useEditorStore((s) => s.selectedNodeIds);
  const selectedEdgeIds = useEditorStore((s) => s.selectedEdgeIds);
  const currentNodeStyle = useEditorStore((s) => s.currentNodeStyle);
  const currentEdgeStyle = useEditorStore((s) => s.currentEdgeStyle);
  const patchCurrentNodeStyle = useEditorStore((s) => s.patchCurrentNodeStyle);
  const patchCurrentEdgeStyle = useEditorStore((s) => s.patchCurrentEdgeStyle);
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
  const nodeStyle: FlowNodeStyle = firstNode?.style ?? currentNodeStyle;
  const edgeStyle = firstEdge ?? currentEdgeStyle;
  const showNodeStyle = Boolean(firstNode) || (!firstNode && !firstEdge);
  const showEdgeStyle = Boolean(firstEdge) || (!firstNode && !firstEdge);

  const applyNodePatch = (patch: Partial<FlowNodeStyle>) => {
    if (!canEdit) return;
    if (selectedNodeIds.length > 0) yjs.updateNodesStyle(selectedNodeIds, patch);
    patchCurrentNodeStyle(patch);
  };

  const applyEdgePatch = (
    patch: Partial<{
      routeType: typeof currentEdgeStyle.routeType;
      lineStyle: typeof currentEdgeStyle.lineStyle;
      stroke: string;
      strokeWidth: typeof currentEdgeStyle.strokeWidth;
      startArrow: typeof currentEdgeStyle.startArrow;
      endArrow: typeof currentEdgeStyle.endArrow;
    }>,
  ) => {
    if (!canEdit) return;
    if (selectedEdgeIds.length > 0) yjs.updateEdgesProps(selectedEdgeIds, patch);
    patchCurrentEdgeStyle(patch);
  };

  return (
    <aside className="w-[296px] h-full bg-white border-l border-[#E5E7EB] flex flex-col shrink-0 z-20">
      {/* Drawer Tab Header */}
      <div className="h-10 px-3 border-b border-[#E5E7EB] flex items-end justify-between">
        <UnderlineTabs
          bordered={false}
          value={rightPanelTab === 'comments' ? 'comments' : 'style'}
          onChange={setRightPanelTab}
          items={[
            { id: 'style', label: t('style.tab') },
            {
              id: 'comments',
              label: t('style.commentsTab', {
                count: threads.filter((thread) => thread.status === 'open').length,
              }),
            },
          ]}
        />

        <button
          type="button"
          onClick={() => setRightPanelTab('closed')}
          className="mb-2 p-1 rounded text-[#9CA3AF] hover:text-[#4B5563] hover:bg-[#F3F4F6]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Style Panel */}
      {rightPanelTab === 'style' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-5 text-[12.5px]">
          {!canEdit && (
            <p className="text-[12px] text-[#9CA3AF] bg-[#F9FAFB] border border-[#F3F4F6] rounded-md p-2.5">
              {t('style.readonly')}
            </p>
          )}

          {showNodeStyle && (
            <>
              {!firstNode && (
                <p className="text-[12px] text-[#6B7280] bg-[#F9FAFB] border border-[#F3F4F6] rounded-md p-2.5">
                  {t('style.currentHint')}
                </p>
              )}
              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-2">
                  {t('style.palette')}
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {NODE_PALETTE.map((preset) => {
                    const active =
                      nodeStyle.fill === preset.fill &&
                      nodeStyle.stroke === preset.stroke;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={!canEdit}
                        title={t(`palette.${preset.id}`)}
                        onClick={() =>
                          applyNodePatch({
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
                    {t('style.strokeWidth')}
                  </div>
                  <div className="flex gap-1">
                    {([1, 1.5, 2] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          applyNodePatch({ strokeWidth: w })
                        }
                        className={`flex-1 h-7 rounded border text-[11.5px] ${
                          nodeStyle.strokeWidth === w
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
                    {t('style.borderStyle')}
                  </div>
                  <div className="flex gap-1">
                    {(['solid', 'dashed', 'dotted'] as const).map((ls) => (
                      <button
                        key={ls}
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          applyNodePatch({ lineStyle: ls })
                        }
                        className={`flex-1 h-7 rounded border text-[11.5px] ${
                          nodeStyle.lineStyle === ls
                            ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                            : 'border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB]'
                        }`}
                      >
                        {ls === 'solid'
                          ? t('style.solid')
                          : ls === 'dashed'
                            ? t('style.dashed')
                            : t('style.dotted')}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                    {t('style.fillColor')}
                  </div>
                  <input
                    type="color"
                    disabled={!canEdit}
                    value={/^#[0-9A-Fa-f]{6}$/.test(nodeStyle.fill) ? nodeStyle.fill : '#FFFFFF'}
                    onChange={(e) => {
                      if (document.activeElement !== e.currentTarget) return;
                      applyNodePatch({ fill: e.target.value });
                    }}
                    className="w-full h-8 rounded border border-[#E5E7EB] bg-white"
                  />
                </label>
                <label className="block">
                  <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                    {t('style.strokeColor')}
                  </div>
                  <input
                    type="color"
                    disabled={!canEdit}
                    value={/^#[0-9A-Fa-f]{6}$/.test(nodeStyle.stroke) ? nodeStyle.stroke : '#1F2937'}
                    onChange={(e) => {
                      if (document.activeElement !== e.currentTarget) return;
                      applyNodePatch({ stroke: e.target.value });
                    }}
                    className="w-full h-8 rounded border border-[#E5E7EB] bg-white"
                  />
                </label>
              </div>

              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                  {t('style.opacity')}
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  disabled={!canEdit}
                  value={Math.round((nodeStyle.opacity ?? 1) * 100)}
                  onChange={(e) => {
                    if (document.activeElement !== e.currentTarget) return;
                    applyNodePatch({
                      opacity: Number(e.target.value) / 100,
                    });
                  }}
                  className="w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                    {t('style.fontFamily')}
                  </div>
                  <select
                    disabled={!canEdit}
                    value={nodeStyle.fontFamily ?? 'sans'}
                    onChange={(e) => {
                      if (document.activeElement !== e.currentTarget) return;
                      applyNodePatch({
                        fontFamily: e.target.value as 'sans' | 'serif' | 'mono' | 'hand',
                      });
                    }}
                    className="w-full h-8 rounded border border-[#E5E7EB] px-2 text-[12px]"
                  >
                    <option value="sans">{t('style.fontSans')}</option>
                    <option value="serif">{t('style.fontSerif')}</option>
                    <option value="mono">{t('style.fontMono')}</option>
                    <option value="hand">{t('style.fontHand')}</option>
                  </select>
                </div>
                <div>
                  <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                    {t('style.fontSize')}
                  </div>
                  <select
                    disabled={!canEdit}
                    value={nodeStyle.fontSize ?? 14}
                    onChange={(e) => {
                      if (document.activeElement !== e.currentTarget) return;
                      applyNodePatch({
                        fontSize: Number(e.target.value),
                      });
                    }}
                    className="w-full h-8 rounded border border-[#E5E7EB] px-2 text-[12px]"
                  >
                    {[12, 14, 16, 20, 24, 32].map((size) => (
                      <option key={size} value={size}>
                        {size}px
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                  {t('style.fillStyle')}
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(['solid', 'hachure', 'crossHatch', 'none'] as const).map((fs) => (
                    <button
                      key={fs}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => applyNodePatch({ fillStyle: fs })}
                      className={`h-7 rounded border text-[11px] ${
                        (nodeStyle.fillStyle ?? 'solid') === fs
                          ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                          : 'border-[#E5E7EB] text-[#4B5563]'
                      }`}
                    >
                      {t(`style.fill_${fs}`)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                  {t('style.roughness')}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {([0, 1, 2] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => applyNodePatch({ roughness: r })}
                      className={`h-7 rounded border text-[11.5px] ${
                        (nodeStyle.roughness ?? 0) === r
                          ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                          : 'border-[#E5E7EB] text-[#4B5563]'
                      }`}
                    >
                      {t(`style.rough_${r}`)}
                    </button>
                  ))}
                </div>
              </div>

              {firstNode && (
              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                  {t('style.hyperlink')}
                </div>
                <input
                  key={firstNode.id}
                  type="url"
                  disabled={!canEdit}
                  defaultValue={firstNode.hyperlink ?? ''}
                  placeholder="https://"
                  onBlur={(e) =>
                    yjs.updateNodeProps(firstNode.id, {
                      hyperlink: e.target.value.trim() || null,
                    })
                  }
                  className="w-full h-8 px-2.5 rounded-md border border-[#E5E7EB] text-[12.5px]"
                />
              </div>
              )}

              {firstNode && firstNode.type === 'image' && (
                <div className="space-y-2">
                  <div className="text-[11.5px] font-medium text-[#6B7280]">{t('style.crop')}</div>
                  {(['x', 'y', 'width', 'height'] as const).map((key) => (
                    <label key={key} className="block text-[11px] text-[#6B7280]">
                      {t(`style.crop_${key}`)}
                      <input
                        type="range"
                        min={key === 'width' || key === 'height' ? 10 : 0}
                        max={100}
                        disabled={!canEdit}
                        value={Math.round(((firstNode.crop ?? { x: 0, y: 0, width: 1, height: 1 })[key]) * 100)}
                        onChange={(e) => {
                          const crop = firstNode.crop ?? { x: 0, y: 0, width: 1, height: 1 };
                          yjs.updateNodeProps(firstNode.id, {
                            crop: { ...crop, [key]: Number(e.target.value) / 100 },
                          });
                        }}
                        className="w-full"
                      />
                    </label>
                  ))}
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => yjs.updateNodeProps(firstNode.id, { crop: null })}
                    className="w-full h-7 rounded border border-[#E5E7EB] text-[12px]"
                  >
                    {t('style.cropReset')}
                  </button>
                </div>
              )}

              {firstNode && firstNode.type === 'line' && (
                <label className="flex items-center gap-2 text-[12.5px] text-[#374151]">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={Boolean(firstNode.arrowEnd)}
                    onChange={(e) =>
                      yjs.updateNodeProps(firstNode.id, { arrowEnd: e.target.checked })
                    }
                  />
                  {t('style.lineArrow')}
                </label>
              )}

              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                  {t('style.textAlign')}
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
                        applyNodePatch({
                          textAlign: al.id,
                        })
                      }
                      className={`flex-1 h-7 rounded border flex items-center justify-center ${
                        nodeStyle.textAlign === al.id
                          ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                          : 'border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB]'
                      }`}
                    >
                      {al.icon}
                    </button>
                  ))}
                </div>
              </div>

              {firstNode && (
              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                  {t('style.layer')}
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => yjs.reorderLayer(selectedNodeIds, 'front')}
                    className="flex-1 h-7 rounded border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] flex items-center justify-center gap-1 text-[11.5px]"
                  >
                    <ArrowUpToLine className="w-3.5 h-3.5" />
                    {t('style.bringFront')}
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => yjs.reorderLayer(selectedNodeIds, 'back')}
                    className="flex-1 h-7 rounded border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] flex items-center justify-center gap-1 text-[11.5px]"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5" />
                    {t('style.sendBack')}
                  </button>
                </div>
              </div>
              )}

              {selectedNodes.length >= 2 && (
                <div className="pt-3 border-t border-[#F3F4F6] space-y-3">
                  <div className="text-[11.5px] font-medium text-[#6B7280]">
                    {t('style.multiSelect', { count: selectedNodes.length })}
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {(
                      [
                        { m: 'left', t: t('style.alignLeft'), i: <AlignStartVertical className="w-3.5 h-3.5" /> },
                        { m: 'centerH', t: t('style.alignCenterH'), i: <AlignCenterVertical className="w-3.5 h-3.5" /> },
                        { m: 'right', t: t('style.alignRight'), i: <AlignEndVertical className="w-3.5 h-3.5" /> },
                        { m: 'top', t: t('style.alignTop'), i: <AlignStartHorizontal className="w-3.5 h-3.5" /> },
                        { m: 'centerV', t: t('style.alignCenterV'), i: <AlignCenterHorizontal className="w-3.5 h-3.5" /> },
                        { m: 'bottom', t: t('style.alignBottom'), i: <AlignEndHorizontal className="w-3.5 h-3.5" /> },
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
                        {t('style.distributeH')}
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
                        {t('style.distributeV')}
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
                    {t('style.group')}
                  </button>
                </div>
              )}
            </>
          )}

          {showEdgeStyle && (
            <div className={showNodeStyle ? 'pt-4 border-t border-[#E5E7EB] space-y-4' : 'space-y-4'}>
              <div className="text-[12px] font-semibold text-[#1F2937]">
                {t('style.edgeStyle')}
              </div>

              {firstEdge && (
              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                  {t('style.edgeLabel')}
                </div>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={firstEdge.label}
                  placeholder={t('style.edgeLabelPlaceholder')}
                  onChange={(e) => yjs.updateEdgeLabel(firstEdge.id, e.target.value)}
                  className="w-full h-8 px-2.5 rounded-md border border-[#E5E7EB] focus:border-[#2563EB] outline-none text-[12.5px]"
                />
              </div>
              )}

              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                  {t('style.route')}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'smoothstep', label: t('style.smoothstep') },
                      { id: 'straight', label: t('style.straight') },
                      { id: 'bezier', label: t('style.bezier') },
                    ] as Array<{ id: EdgeRouteType; label: string }>
                  ).map((rt) => (
                    <button
                      key={rt.id}
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        applyEdgePatch({ routeType: rt.id })
                      }
                      className={`h-7 rounded border text-[11.5px] ${
                        edgeStyle.routeType === rt.id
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
                    {t('style.lineStyle')}
                  </div>
                  <div className="flex gap-1">
                    {(['solid', 'dashed', 'dotted'] as const).map((ls) => (
                      <button
                        key={ls}
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          applyEdgePatch({ lineStyle: ls })
                        }
                        className={`flex-1 h-7 rounded border text-[11.5px] ${
                          edgeStyle.lineStyle === ls
                            ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                            : 'border-[#E5E7EB] text-[#4B5563]'
                        }`}
                      >
                        {ls === 'solid'
                          ? t('style.solid')
                          : ls === 'dashed'
                            ? t('style.dashed')
                            : t('style.dotted')}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                    {t('style.lineWidth')}
                  </div>
                  <div className="flex gap-1">
                    {([1, 1.5, 2] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          applyEdgePatch({ strokeWidth: w })
                        }
                        className={`flex-1 h-7 rounded border text-[11.5px] ${
                          edgeStyle.strokeWidth === w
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
                    {t('style.startArrow')}
                  </div>
                  <select
                    disabled={!canEdit}
                    value={edgeStyle.startArrow}
                    onChange={(e) =>
                      applyEdgePatch({
                        startArrow: e.target.value as ArrowType,
                      })
                    }
                    className="w-full h-7 px-1.5 rounded border border-[#E5E7EB] text-[12px] bg-white"
                  >
                    <option value="none">{t('style.arrowNone')}</option>
                    <option value="arrowClosed">{t('style.arrowClosed')}</option>
                    <option value="arrowOpen">{t('style.arrowOpen')}</option>
                  </select>
                </div>
                <div>
                  <div className="text-[11.5px] font-medium text-[#6B7280] mb-1">
                    {t('style.endArrow')}
                  </div>
                  <select
                    disabled={!canEdit}
                    value={edgeStyle.endArrow}
                    onChange={(e) =>
                      applyEdgePatch({
                        endArrow: e.target.value as ArrowType,
                      })
                    }
                    className="w-full h-7 px-1.5 rounded border border-[#E5E7EB] text-[12px] bg-white"
                  >
                    <option value="none">{t('style.arrowNone')}</option>
                    <option value="arrowClosed">{t('style.arrowClosed')}</option>
                    <option value="arrowOpen">{t('style.arrowOpen')}</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">
                  {t('style.lineColor')}
                </div>
                <div className="flex items-center gap-2">
                  {EDGE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        applyEdgePatch({ stroke: c })
                      }
                      className={`w-6 h-6 rounded-full border ${
                        edgeStyle.stroke === c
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

        </div>
      )}

      {/* Comments Panel */}
      {rightPanelTab === 'comments' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-3 pt-1 border-b border-[#F3F4F6] flex items-end justify-between gap-2">
            <UnderlineTabs
              bordered={false}
              value={commentFilter}
              onChange={setCommentFilter}
              items={[
                { id: 'open', label: t('comments.filterOpen') },
                { id: 'resolved', label: t('comments.filterResolved') },
                { id: 'mine', label: t('comments.filterMine') },
              ]}
            />

            <button
              type="button"
              onClick={toggleHideCommentPins}
              title={hideCommentPins ? t('comments.showPins') : t('comments.hidePins')}
              className="mb-2 p-1 rounded text-[#6B7280] hover:bg-[#F3F4F6]"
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
                  ? t('comments.emptyOpen')
                  : t('comments.emptyFilter')}
              </div>
            ) : (
              filteredThreads.map((thread) => {
                const pos = computeThreadPinPosition(thread, nodeMap);
                const firstMsg = thread.messages[0];
                const isActive = activeThreadId === thread.id;
                return (
                  <div
                    key={thread.id}
                    onClick={() => onFocusThread(thread)}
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
                            : thread.anchorType === 'node'
                              ? 'bg-[#EFF6FF] text-[#2563EB]'
                              : 'bg-[#FEF3C7] text-[#B45309]'
                        }`}
                      >
                        #{thread.seqNo}{' '}
                        {pos.orphaned
                          ? t('comments.orphaned')
                          : pos.nodeLabel
                            ? pos.nodeLabel
                            : t('comments.canvasComment')}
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
                              thread.status === 'open' ? 'resolved' : 'open';
                            const res = await api.setCommentThreadStatus(
                              thread.id,
                              nextStatus,
                              shareToken,
                            );
                            updateStatus(
                              thread.id,
                              res.status,
                              res.resolvedBy,
                              res.resolvedAt,
                            );
                            showToast(
                              nextStatus === 'resolved'
                                ? t('comments.resolvedToast', { seq: thread.seqNo })
                                : t('comments.reopenedToast', { seq: thread.seqNo }),
                            );
                          }}
                          className="text-[11px] text-[#6B7280] hover:text-[#2563EB] flex items-center gap-0.5 shrink-0"
                        >
                          {thread.status === 'open' ? (
                            <>
                              <Check className="w-3 h-3" /> {t('comments.resolve')}
                            </>
                          ) : (
                            <>
                              <RotateCcw className="w-3 h-3" /> {t('comments.reopen')}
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

                    {thread.messages.length > 1 && (
                      <div className="mt-1.5 text-[11px] text-[#6B7280]">
                        {t('comments.replyCount', { count: thread.messages.length - 1 })}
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
