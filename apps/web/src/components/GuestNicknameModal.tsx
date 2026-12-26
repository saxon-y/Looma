import React, { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { translateCaughtError } from '../i18n/errors';
import { useAuthStore } from '../stores/useAuthStore';
import { Link } from '../lib/router';

interface GuestNicknameModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  onCompleted?: () => void;
}

export function GuestNicknameModal({
  open,
  onOpenChange,
  title,
  description,
  onCompleted,
}: GuestNicknameModalProps) {
  const { t } = useTranslation();
  const loginGuest = useAuthStore((s) => s.loginGuest);

  const [nickname, setNickname] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nickname.trim();
    if (!clean) {
      setErr(t('guest.required'));
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      await loginGuest(clean);
      onOpenChange(false);
      onCompleted?.();
    } catch (error) {
      setErr(translateCaughtError(error, 'guest.loginFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/25 backdrop-blur-[1px] z-50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[90vw] max-w-[380px] bg-white border border-[#E5E7EB] rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.12)] p-5 z-50">
          <div className="flex items-center justify-between mb-2">
            <Dialog.Title className="text-[15px] font-semibold text-[#111827]">
              {title ?? t('guest.title')}
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                className="p-1 rounded text-[#9CA3AF] hover:text-[#4B5563]"
              >
                <X className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>
          <p className="text-[12.5px] text-[#6B7280] leading-relaxed mb-4">
            {description ?? t('guest.description')}
          </p>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <input
              type="text"
              autoFocus
              maxLength={32}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder={t('guest.placeholder')}
              className="w-full h-9 px-3 text-[13px] border border-[#E5E7EB] focus:border-[#2563EB] rounded-md outline-none"
            />
            {err && <p className="text-[12px] text-[#DC2626]">{err}</p>}
            <button
              type="submit"
              disabled={submitting || !nickname.trim()}
              className="w-full h-9 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium disabled:opacity-40 transition"
            >
              {submitting ? t('guest.submitting') : t('guest.confirm')}
            </button>
          </form>

          <div className="mt-4 pt-3 border-t border-[#F3F4F6]">
            <Link
              to={`/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`}
              className="w-full h-9 rounded-md border border-[#E5E7EB] hover:bg-[#F9FAFB] text-[#374151] text-[12.5px] font-medium flex items-center justify-center transition"
            >
              {t('guest.loginWithAccount')}
            </Link>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
