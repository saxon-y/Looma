import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, Copy, RefreshCw, Trash2, UserPlus, X } from 'lucide-react';
import type {
  DocumentMemberDTO,
  EffectiveRole,
  LinkPermission,
  MemberRole,
} from '@looma/shared';
import { useTranslation } from 'react-i18next';
import { translateCaughtError } from '../i18n/errors';
import { api } from '../lib/api';
import { useEditorStore } from '../stores/useEditorStore';

interface ShareModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  docId: string;
  myRole: EffectiveRole;
  initialLinkToken: string;
  initialLinkPermission: LinkPermission;
  initialAllowGuest: boolean;
  members: DocumentMemberDTO[];
  onUpdated: (patch: {
    linkToken?: string;
    linkPermission?: LinkPermission;
    allowGuest?: boolean;
    members?: DocumentMemberDTO[];
  }) => void;
}

export function ShareModal({
  open,
  onOpenChange,
  docId,
  myRole,
  initialLinkToken,
  initialLinkPermission,
  initialAllowGuest,
  members,
  onUpdated,
}: ShareModalProps) {
  const { t } = useTranslation();
  const showToast = useEditorStore((s) => s.showToast);
  const isOwner = myRole === 'owner';

  const [linkToken, setLinkToken] = useState(initialLinkToken);
  const [linkPermission, setLinkPermission] =
    useState<LinkPermission>(initialLinkPermission);
  const [allowGuest, setAllowGuest] = useState(initialAllowGuest);
  const [memberList, setMemberList] = useState<DocumentMemberDTO[]>(members);
  const [copied, setCopied] = useState(false);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<MemberRole>('editor');
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    setLinkToken(initialLinkToken);
    setLinkPermission(initialLinkPermission);
    setAllowGuest(initialAllowGuest);
    setMemberList(members);
  }, [initialLinkToken, initialLinkPermission, initialAllowGuest, members, open]);

  useEffect(() => {
    if (open && isOwner) {
      api
        .getShare(docId)
        .then((res) => {
          setLinkToken(res.linkToken);
          setLinkPermission(res.linkPermission);
          setAllowGuest(res.allowGuest);
          setMemberList(res.members);
          onUpdated(res);
        })
        .catch(() => {});
    }
  }, [open, isOwner, docId, onUpdated]);

  const shareUrl = `${window.location.origin}/canvas/${docId}${
    linkToken ? `?shareToken=${linkToken}` : ''
  }`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showToast(t('share.copiedToast'));
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(t('share.copyFailed'));
    }
  };

  const handleUpdateLink = async (patch: {
    linkPermission?: LinkPermission;
    allowGuest?: boolean;
    regenerateToken?: boolean;
  }) => {
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await api.updateShare(docId, patch);
      setLinkToken(res.linkToken);
      setLinkPermission(res.linkPermission);
      setAllowGuest(res.allowGuest);
      onUpdated(res);
      showToast(patch.regenerateToken ? t('share.resetToast') : t('share.updatedToast'));
    } catch (err) {
      setErrMsg(translateCaughtError(err, 'share.updateFailed'));
    } finally {
      setBusy(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const added = await api.inviteMember(docId, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      const next = [
        ...memberList.filter((m) => m.userId !== added.userId),
        { ...added, invitedAt: new Date().toISOString() },
      ];
      setMemberList(next);
      onUpdated({ members: next });
      setInviteEmail('');
      showToast(t('share.invitedToast', { name: added.name }));
    } catch (err) {
      setErrMsg(translateCaughtError(err, 'share.inviteFailed'));
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    setBusy(true);
    try {
      await api.removeMember(docId, userId);
      const next = memberList.filter((m) => m.userId !== userId);
      setMemberList(next);
      onUpdated({ members: next });
      showToast(t('share.removedToast'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/25 backdrop-blur-[1px] z-50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[92vw] max-w-[460px] bg-white border border-[#E5E7EB] rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.12)] p-5 z-50">
          <div className="flex items-center justify-between mb-4">
            <Dialog.Title className="text-[15px] font-semibold text-[#111827]">
              {t('share.title')}
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                className="p-1 rounded text-[#9CA3AF] hover:text-[#4B5563] hover:bg-[#F3F4F6]"
              >
                <X className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>

          {/* Share Link Box */}
          <div className="space-y-2.5 pb-4 border-b border-[#F3F4F6]">
            <label className="block text-[12px] font-medium text-[#4B5563]">
              {t('share.link')}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.target.select()}
                className="flex-1 h-9 px-2.5 text-[12.5px] text-[#374151] bg-[#F9FAFB] border border-[#E5E7EB] rounded-md outline-none"
              />
              <button
                type="button"
                onClick={() => void copyLink()}
                className="h-9 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12.5px] font-medium flex items-center gap-1.5 shrink-0"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copied ? t('share.copied') : t('share.copy')}
              </button>
            </div>

            {isOwner ? (
              <div className="pt-2 space-y-2.5 text-[12.5px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4B5563]">{t('share.linkAudience')}</span>
                  <select
                    disabled={busy}
                    value={linkPermission}
                    onChange={(e) =>
                      void handleUpdateLink({
                        linkPermission: e.target.value as LinkPermission,
                      })
                    }
                    className="h-8 px-2.5 rounded-md border border-[#E5E7EB] bg-white text-[#1F2937] outline-none focus:border-[#2563EB]"
                  >
                    <option value="none">{t('roles.linkNone')}</option>
                    <option value="viewer">{t('roles.linkViewer')}</option>
                    <option value="commenter">{t('roles.linkCommenter')}</option>
                    <option value="editor">{t('roles.linkEditor')}</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-[#4B5563] cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={allowGuest}
                      onChange={(e) =>
                        void handleUpdateLink({ allowGuest: e.target.checked })
                      }
                      className="rounded border-[#D1D5DB] accent-[#2563EB]"
                    />
                    {t('share.allowGuest')}
                  </label>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void handleUpdateLink({ regenerateToken: true })
                    }
                    className="text-[11.5px] text-[#6B7280] hover:text-[#2563EB] flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    {t('share.resetLink')}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[11.5px] text-[#9CA3AF]">
                {t('share.ownerOnly')}
              </p>
            )}
          </div>

          {/* Member Management (Owner) */}
          {isOwner && (
            <div className="pt-4 space-y-3">
              <div className="text-[12px] font-medium text-[#4B5563]">
                {t('share.inviteByEmail')}
              </div>
              <form onSubmit={(e) => void handleInvite(e)} className="flex gap-1.5">
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder={t('share.emailPlaceholder')}
                  className="flex-1 h-8 px-2.5 text-[12.5px] border border-[#E5E7EB] focus:border-[#2563EB] rounded-md outline-none"
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as MemberRole)}
                  className="h-8 px-2 text-[12px] border border-[#E5E7EB] rounded-md bg-white"
                >
                  <option value="editor">{t('roles.editor')}</option>
                  <option value="commenter">{t('roles.commenter')}</option>
                  <option value="viewer">{t('roles.viewer')}</option>
                </select>
                <button
                  type="submit"
                  disabled={busy || !inviteEmail.trim()}
                  className="h-8 px-2.5 rounded-md bg-[#1F2937] hover:bg-[#111827] text-white text-[12px] flex items-center gap-1 disabled:opacity-40"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {t('share.invite')}
                </button>
              </form>

              {errMsg && (
                <p className="text-[12px] text-[#DC2626]">{errMsg}</p>
              )}

              {memberList.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pt-1">
                  {memberList.map((m) => (
                    <div
                      key={m.userId}
                      className="flex items-center justify-between py-1.5 px-2 rounded-md bg-[#F9FAFB] text-[12.5px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-6 h-6 rounded-full text-[11px] text-white flex items-center justify-center shrink-0"
                          style={{ background: m.avatarColor }}
                        >
                          {m.name.slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <div className="font-medium text-[#1F2937] truncate">
                            {m.name}
                          </div>
                          <div className="text-[11px] text-[#9CA3AF] truncate">
                            {m.email}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11.5px] text-[#6B7280]">
                          {m.role === 'editor'
                            ? t('roles.editor')
                            : m.role === 'commenter'
                              ? t('roles.commenter')
                              : t('roles.viewer')}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRemoveMember(m.userId)}
                          className="p-1 text-[#9CA3AF] hover:text-[#DC2626]"
                          title={t('share.removeMember')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
