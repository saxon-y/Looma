import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from '../lib/router';
import {
  ChevronLeft,
  Clock,
  Download,
  MessageSquare,
  ScanLine,
  Settings,
  Share2,
  UserPlus,
} from 'lucide-react';
import { hasMinRole } from '@looma/shared';
import { LanguageSwitcher } from './LanguageSwitcher';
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
  showAi?: boolean;
}

export function TopBar({
  onRenameTitle,
  onOpenShare,
  onOpenExport,
  onOpenVersions,
  onOpenAiSketch,
  onOpenGuestModal,
  showAi = true,
}: TopBarProps) {
  const { t } = useTranslation();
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

  const roleLabel =
    myRole === 'commenter' ? t('roles.commenter') : t('roles.viewer');

  return (
    <header className="h-[52px] bg-white border-b border-[#E5E7EB] px-3.5 flex items-center justify-between gap-3 shrink-0 z-30">
      <div className="flex items-center gap-2.5 min-w-0">
        <Link
          to="/app"
          title={t('topbar.back')}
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
            title={canEdit ? t('topbar.rename') : docTitle}
            className={`text-[14px] font-medium text-[#1F2937] truncate max-w-[180px] sm:max-w-[260px] px-1.5 py-0.5 rounded ${
              canEdit ? 'hover:bg-[#F3F4F6] cursor-text' : 'cursor-default'
            }`}
          >
            {docTitle}
          </button>
        )}

        <div
          className="hidden md:flex items-center gap-1.5 text-[11.5px] text-[#6B7280] px-2 py-0.5 rounded-full bg-[#F9FAFB] border border-[#F3F4F6] shrink-0"
          title={
            syncStatus === 'synced'
              ? t('topbar.syncedHint')
              : syncStatus === 'syncing'
                ? t('topbar.syncingHint')
                : t('topbar.offlineHint')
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
              ? t('topbar.saved')
              : syncStatus === 'syncing'
                ? t('topbar.syncing')
                : t('topbar.offline')}
          </span>
        </div>

        {myRole !== 'owner' && myRole !== 'editor' && myRole !== 'none' && (
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#4B5563] shrink-0">
            {roleLabel}
          </span>
        )}
      </div>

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
            {t('topbar.following', { name: followedPeer.name })}
          </button>
        )}

        <div className="flex items-center -space-x-1.5 mr-1">
          {actor && (
            <div
              title={t('topbar.you', { name: actor.name })}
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
                    ? t('topbar.stopFollow', { name: peer.name })
                    : t('topbar.follow', { name: peer.name })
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
              title={t('topbar.overflow', { count: overflowCount })}
              className="w-7 h-7 rounded-full border-2 border-white bg-[#F3F4F6] text-[#4B5563] text-[11px] font-medium flex items-center justify-center"
            >
              +{overflowCount}
            </div>
          )}
        </div>

        <LanguageSwitcher />
        {actor?.type === 'user' && (
          <Link
            to="/settings/models"
            title={t('settings.title')}
            className="h-8 px-2.5 rounded-md text-[#4B5563] hover:text-[#1F2937] hover:bg-[#F3F4F6] text-[12.5px] flex items-center gap-1.5 transition"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden lg:inline">{t('settings.title')}</span>
          </Link>
        )}

        {!actor && (
          <button
            type="button"
            onClick={onOpenGuestModal}
            className="h-8 px-2.5 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[12.5px] text-[#374151] flex items-center gap-1.5 transition"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {t('topbar.setNickname')}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenVersions}
          title={t('topbar.versions')}
          className="h-8 px-2.5 rounded-md text-[#4B5563] hover:text-[#1F2937] hover:bg-[#F3F4F6] text-[12.5px] flex items-center gap-1.5 transition"
        >
          <Clock className="w-4 h-4" />
          <span className="hidden lg:inline">{t('topbar.versionsShort')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          title={t('topbar.export')}
          className="h-8 px-2.5 rounded-md text-[#4B5563] hover:text-[#1F2937] hover:bg-[#F3F4F6] text-[12.5px] flex items-center gap-1.5 transition"
        >
          <Download className="w-4 h-4" />
          <span className="hidden lg:inline">{t('topbar.exportShort')}</span>
        </button>

        {canEdit && showAi && (
          <button
            type="button"
            onClick={onOpenAiSketch}
            title={t('topbar.aiHint')}
            className="h-8 px-2.5 rounded-md border border-[#DBEAFE] bg-[#EFF6FF]/70 hover:bg-[#DBEAFE]/80 text-[#1D4ED8] text-[12.5px] font-medium flex items-center gap-1.5 transition"
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{t('topbar.aiShort')}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenShare}
          className="h-8 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12.5px] font-medium flex items-center gap-1.5 transition shadow-2xs"
        >
          <Share2 className="w-3.5 h-3.5" />
          {t('topbar.share')}
        </button>

        <button
          type="button"
          onClick={() =>
            setRightPanelTab(
              rightPanelTab === 'comments' ? 'closed' : 'comments',
            )
          }
          title={t('topbar.comments')}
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
