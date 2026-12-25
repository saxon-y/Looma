import React, { useEffect, useState } from 'react';
import { Link } from '../lib/router';
import {
  ChevronLeft,
  Clock,
  Download,
  MessageSquare,
  ScanLine,
  Share2,
  UserPlus,
} from 'lucide-react';
import { hasMinRole } from '@looma/shared';
import { useAuthStore } from '../stores/useAuthStore';
import { useCommentStore } from '../stores/useCommentStore';
import { useEditorStore } from '../stores/useEditorStore';

interface TopBarProps {
  onRenameTitle: (title: string) => Promise<void>;
  onOpenShare: () => void;
  onOpenExport: () => void;
  onOpenVersions: () => void;
  onOpenAiSketch: () => void;
  onOpenGuestModal: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  owner: '所有者',
  editor: '可编辑',
  commenter: '可评论',
  viewer: '仅查看',
};

export function TopBar({
  onRenameTitle,
  onOpenShare,
  onOpenExport,
  onOpenVersions,
  onOpenAiSketch,
  onOpenGuestModal,
}: TopBarProps) {
  const actor = useAuthStore((s) => s.actor);
  const myRole = useEditorStore((s) => s.myRole);
  const docTitle = useEditorStore((s) => s.docTitle);
  const syncStatus = useEditorStore((s) => s.syncStatus);
  const peers = useEditorStore((s) => s.peers);
  const followingClientId = useEditorStore((s) => s.followingClientId);
  const setFollowingClientId = useEditorStore((s) => s.setFollowingClientId);
  const rightPanelTab = useEditorStore((s) => s.rightPanelTab);
  const setRightPanelTab = useEditorStore((s) => s.setRightPanelTab);

  const openCommentCount = useCommentStore(
    (s) => s.threads.filter((t) => t.status === 'open').length,
  );

  const [titleDraft, setTitleDraft] = useState(docTitle);
  const [editingTitle, setEditingTitle] = useState(false);

  useEffect(() => {
    if (!editingTitle) setTitleDraft(docTitle);
  }, [docTitle, editingTitle]);

  const canEdit = hasMinRole(myRole, 'editor');
  const visiblePeers = peers.slice(0, 5);
  const overflowCount = Math.max(0, peers.length - 5);
  const followedPeer = peers.find((p) => p.clientId === followingClientId);

  const commitTitle = async () => {
    setEditingTitle(false);
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setTitleDraft(docTitle);
      return;
    }
    if (trimmed !== docTitle) {
      await onRenameTitle(trimmed);
    }
  };

  return (
    <header className="h-[52px] bg-white border-b border-[#E5E7EB] px-3.5 flex items-center justify-between gap-3 shrink-0 z-30">
      {/* Left: Back + Brand + Editable Document Title + Sync Status */}
      <div className="flex items-center gap-2.5 min-w-0">
        <Link
          to="/"
          title="返回文档工作台"
          className="h-8 px-2 rounded-md text-[#6B7280] hover:text-[#1F2937] hover:bg-[#F3F4F6] flex items-center gap-1 text-[13px] transition shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
          <img
            src="/logo.png"
            alt="Looma"
            className="w-5 h-5 rounded-xs object-contain"
          />
          <span className="font-semibold text-[#1F2937] hidden sm:inline">
            Looma
          </span>
        </Link>

        <div className="w-px h-4 bg-[#E5E7EB] shrink-0" />

        {editingTitle && canEdit ? (
          <input
            type="text"
            value={titleDraft}
            autoFocus
            maxLength={120}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={() => void commitTitle()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void commitTitle();
              if (e.key === 'Escape') {
                setTitleDraft(docTitle);
                setEditingTitle(false);
              }
            }}
            className="h-7 px-2 text-[14px] font-medium text-[#1F2937] bg-[#F9FAFB] border border-[#2563EB] rounded-md outline-none w-52 sm:w-64"
          />
        ) : (
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => canEdit && setEditingTitle(true)}
            title={canEdit ? '点击重命名文档' : docTitle}
            className={`text-[14px] font-medium text-[#1F2937] truncate max-w-[180px] sm:max-w-[260px] px-1.5 py-0.5 rounded ${
              canEdit ? 'hover:bg-[#F3F4F6] cursor-text' : 'cursor-default'
            }`}
          >
            {docTitle}
          </button>
        )}

        {/* Sync badge */}
        <div
          className="hidden md:flex items-center gap-1.5 text-[11.5px] text-[#6B7280] px-2 py-0.5 rounded-full bg-[#F9FAFB] border border-[#F3F4F6] shrink-0"
          title={
            syncStatus === 'synced'
              ? '所有更改已实时同步'
              : syncStatus === 'syncing'
                ? '正在同步更改'
                : '当前离线，更改暂存在本地浏览器中'
          }
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              syncStatus === 'synced'
                ? 'bg-[#059669]'
                : syncStatus === 'syncing'
                  ? 'bg-[#D97706] animate-pulse'
                  : 'bg-[#DC2626]'
            }`}
          />
          <span>
            {syncStatus === 'synced'
              ? '已保存'
              : syncStatus === 'syncing'
                ? '同步中'
                : '离线编辑'}
          </span>
        </div>

        {/* Read-only / Commenter role badge */}
        {myRole !== 'owner' && myRole !== 'editor' && myRole !== 'none' && (
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#4B5563] shrink-0">
            {ROLE_LABELS[myRole] || myRole}
          </span>
        )}
      </div>

      {/* Right: Following Pill + Collaborator Avatars + Action Buttons */}
      <div className="flex items-center gap-2 shrink-0">
        {followedPeer && (
          <button
            type="button"
            onClick={() => setFollowingClientId(null)}
            className="h-7 px-2.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] text-[12px] font-medium flex items-center gap-1.5 hover:bg-[#DBEAFE] transition"
          >
            <span
              className="w-2 h-2 rounded-full"
              style={{ background: followedPeer.color }}
            />
            正在跟随 {followedPeer.name} · 退出
          </button>
        )}

        {/* Collaborators avatar stack */}
        <div className="flex items-center -space-x-1.5 mr-1">
          {actor && (
            <div
              title={`${actor.name}（我）`}
              className="w-7 h-7 rounded-full border-2 border-white text-[11px] font-semibold text-white flex items-center justify-center shadow-2xs"
              style={{ background: actor.color }}
            >
              {actor.name.slice(0, 1)}
            </div>
          )}
          {visiblePeers.map((peer) => {
            const isFollowing = followingClientId === peer.clientId;
            return (
              <button
                key={peer.clientId}
                type="button"
                onClick={() =>
                  setFollowingClientId(isFollowing ? null : peer.clientId)
                }
                title={
                  isFollowing
                    ? `停止跟随 ${peer.name}`
                    : `点击跟随 ${peer.name} 的视角`
                }
                className={`w-7 h-7 rounded-full border-2 text-[11px] font-semibold text-white flex items-center justify-center transition hover:scale-105 cursor-pointer ${
                  isFollowing
                    ? 'border-[#2563EB] ring-2 ring-[#93C5FD]'
                    : 'border-white'
                }`}
                style={{ background: peer.color }}
              >
                {peer.name.slice(0, 1)}
              </button>
            );
          })}
          {overflowCount > 0 && (
            <div
              title={`还有 ${overflowCount} 位协作者在线`}
              className="w-7 h-7 rounded-full border-2 border-white bg-[#F3F4F6] text-[#4B5563] text-[11px] font-medium flex items-center justify-center"
            >
              +{overflowCount}
            </div>
          )}
        </div>

        {!actor && (
          <button
            type="button"
            onClick={onOpenGuestModal}
            className="h-8 px-2.5 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[12.5px] text-[#374151] flex items-center gap-1.5 transition"
          >
            <UserPlus className="w-3.5 h-3.5" />
            设置昵称
          </button>
        )}

        <button
          type="button"
          onClick={onOpenVersions}
          title="版本历史"
          className="h-8 px-2.5 rounded-md text-[#4B5563] hover:text-[#1F2937] hover:bg-[#F3F4F6] text-[12.5px] flex items-center gap-1.5 transition"
        >
          <Clock className="w-4 h-4" />
          <span className="hidden lg:inline">版本</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          title="导出或导入"
          className="h-8 px-2.5 rounded-md text-[#4B5563] hover:text-[#1F2937] hover:bg-[#F3F4F6] text-[12.5px] flex items-center gap-1.5 transition"
        >
          <Download className="w-4 h-4" />
          <span className="hidden lg:inline">导出</span>
        </button>

        {canEdit && (
          <button
            type="button"
            onClick={onOpenAiSketch}
            title="上传手绘草图或截图，AI 还原为可编辑矢量流程图"
            className="h-8 px-2.5 rounded-md border border-[#DBEAFE] bg-[#EFF6FF]/70 hover:bg-[#DBEAFE]/80 text-[#1D4ED8] text-[12.5px] font-medium flex items-center gap-1.5 transition"
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">识图还原</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenShare}
          className="h-8 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12.5px] font-medium flex items-center gap-1.5 transition shadow-2xs"
        >
          <Share2 className="w-3.5 h-3.5" />
          分享
        </button>

        <button
          type="button"
          onClick={() =>
            setRightPanelTab(
              rightPanelTab === 'comments' ? 'closed' : 'comments',
            )
          }
          title="评论面板"
          className={`h-8 px-2.5 rounded-md border text-[12.5px] flex items-center gap-1.5 transition ${
            rightPanelTab === 'comments'
              ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#2563EB]'
              : 'bg-white border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB]'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>{openCommentCount}</span>
        </button>
      </div>
    </header>
  );
}
