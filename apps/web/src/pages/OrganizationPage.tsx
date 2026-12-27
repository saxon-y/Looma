import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  WORKSPACE_PATH,
  invitePath,
  isOrganizationAdmin,
  orgWorkspacePath,
  type OrganizationDetailDTO,
} from '@looma/shared';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { UnderlineTabs } from '../components/UnderlineTabs';
import { translateCaughtError } from '../i18n/errors';
import { api } from '../lib/api';
import { Link, navigate } from '../lib/router';
import { useAuthStore } from '../stores/useAuthStore';

type OrgTab = 'members' | 'usage';

export function OrganizationPage({ orgId }: { orgId: string }) {
  const { t } = useTranslation();
  const actor = useAuthStore((s) => s.actor);
  const loadingAuth = useAuthStore((s) => s.loading);
  const registered = actor?.type === 'user';
  const [org, setOrg] = useState<OrganizationDetailDTO | null>(null);
  const [tab, setTab] = useState<OrgTab>('members');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'member'>('member');
  const [notice, setNotice] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2400);
  };

  const refresh = useCallback(async () => {
    const detail = await api.getOrganization(orgId);
    setOrg(detail);
  }, [orgId]);

  useEffect(() => {
    if (loadingAuth) return;
    if (!registered) {
      navigate(`/login?returnTo=${encodeURIComponent(`/orgs/${orgId}`)}`, true);
      return;
    }
    void refresh().catch((err) => {
      showNotice(translateCaughtError(err, 'org.loadFailed'));
    });
  }, [loadingAuth, registered, orgId, refresh]);

  const canManage = isOrganizationAdmin(org?.role);

  const handleInvite = async () => {
    if (!email.trim()) return;
    setBusy(true);
    try {
      const invite = await api.inviteOrganizationMember(orgId, {
        email: email.trim(),
        role,
      });
      setEmail('');
      setInviteLink(`${window.location.origin}${invitePath(invite.token)}`);
      await refresh();
      showNotice(t('org.invited'));
    } catch (err) {
      showNotice(translateCaughtError(err, 'org.inviteFailed'));
    } finally {
      setBusy(false);
    }
  };

  if (loadingAuth || !registered || !org) {
    return (
      <div className="flex min-h-screen items-center justify-center text-[13px] text-[#6B7280]">
        {t('common.loading')}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#1F2937]">
      <header className="sticky top-0 z-20 flex min-h-[58px] items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <Link to={orgWorkspacePath(org.id)} className="flex items-center gap-2.5">
            <img src="/logo.png" alt="Looma" className="h-7 w-7 rounded-md object-contain" />
            <span className="text-[16px] font-semibold tracking-tight text-[#111827]">
              Looma
            </span>
          </Link>
          <span className="text-[#D1D5DB]">/</span>
          <span className="text-[13px] text-[#4B5563]">{org.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <Link
            to={orgWorkspacePath(org.id)}
            className="flex h-8 items-center rounded-md border border-[#E5E7EB] px-3 text-[12.5px] text-[#374151] hover:bg-[#F9FAFB]"
          >
            {t('org.backToSpace')}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <h1 className="text-[20px] font-semibold text-[#111827]">{org.name}</h1>
        <p className="mt-1 text-[13px] text-[#6B7280]">{t('org.manageHint')}</p>

        <div className="mt-6">
          <UnderlineTabs
            value={tab}
            onChange={setTab}
            items={[
              { id: 'members', label: t('org.tabMembers') },
              { id: 'usage', label: t('org.tabUsage') },
            ]}
          />
        </div>

        {tab === 'members' ? (
          <div className="mt-6 space-y-6">
            {canManage && (
              <section className="rounded-xl border border-[#E5E7EB] bg-white p-4">
                <h2 className="text-[14px] font-medium text-[#111827]">
                  {t('org.inviteTitle')}
                </h2>
                <p className="mt-1 text-[12.5px] text-[#6B7280]">
                  {t('org.inviteHint')}
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('org.inviteEmail')}
                    className="h-9 flex-1 rounded-lg border border-[#E5E7EB] px-3 text-[13px] outline-none focus:border-[#2563EB]"
                  />
                  {org.role === 'owner' && (
                    <select
                      value={role}
                      onChange={(e) =>
                        setRole(e.target.value === 'admin' ? 'admin' : 'member')
                      }
                      className="h-9 rounded-lg border border-[#E5E7EB] px-2 text-[13px]"
                    >
                      <option value="member">{t('org.roleMember')}</option>
                      <option value="admin">{t('org.roleAdmin')}</option>
                    </select>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleInvite()}
                    className="h-9 rounded-lg bg-[#2563EB] px-4 text-[13px] font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                  >
                    {t('org.sendInvite')}
                  </button>
                </div>
                {inviteLink && (
                  <p className="mt-3 break-all text-[12px] text-[#4B5563]">
                    {t('org.inviteLink')}: {inviteLink}
                  </p>
                )}
              </section>
            )}

            <section className="rounded-xl border border-[#E5E7EB] bg-white">
              {org.members.map((member) => (
                <div
                  key={member.userId}
                  className="flex items-center justify-between gap-3 border-b border-[#F3F4F6] px-4 py-3 last:border-b-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-medium text-[#111827]">
                      {member.name}
                    </p>
                    <p className="truncate text-[12px] text-[#9CA3AF]">
                      {member.email} · {t(`org.role.${member.role}`)}
                    </p>
                  </div>
                  {org.role === 'owner' && member.role !== 'owner' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateOrganizationMember(org.id, member.userId, {
                            role: member.role === 'admin' ? 'member' : 'admin',
                          });
                          await refresh();
                        }}
                        className="text-[12px] text-[#2563EB]"
                      >
                        {member.role === 'admin'
                          ? t('org.makeMember')
                          : t('org.makeAdmin')}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.removeOrganizationMember(org.id, member.userId);
                          await refresh();
                        }}
                        className="text-[12px] text-[#DC2626]"
                      >
                        {t('org.removeMember')}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </section>

            {canManage && org.invites.length > 0 && (
              <section className="rounded-xl border border-[#E5E7EB] bg-white p-4">
                <h2 className="text-[14px] font-medium text-[#111827]">
                  {t('org.pendingInvites')}
                </h2>
                <div className="mt-3 space-y-2">
                  {org.invites.map((invite) => (
                    <div
                      key={invite.id}
                      className="flex items-center justify-between gap-3 text-[12.5px]"
                    >
                      <span>
                        {invite.email} · {t(`org.role.${invite.role}`)}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.revokeOrganizationInvite(org.id, invite.id);
                          await refresh();
                        }}
                        className="text-[#DC2626]"
                      >
                        {t('org.revokeInvite')}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
          <section className="mt-6 rounded-xl border border-[#E5E7EB] bg-white p-4">
            <p className="text-[13px] text-[#6B7280]">{t('org.usageHint')}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[#F3F4F6] p-3">
                <p className="text-[12px] text-[#9CA3AF]">{t('org.seats')}</p>
                <p className="mt-1 text-[16px] font-medium text-[#111827]">
                  {org.seatUsed}
                  {org.seatLimit == null ? ` / ${t('org.unlimited')}` : ` / ${org.seatLimit}`}
                </p>
              </div>
              {org.quotas.map((quota) => (
                <div
                  key={quota.metric}
                  className="rounded-lg border border-[#F3F4F6] p-3"
                >
                  <p className="text-[12px] text-[#9CA3AF]">
                    {t(`org.metric.${quota.metric}`)}
                  </p>
                  <p className="mt-1 text-[16px] font-medium text-[#111827]">
                    {quota.used}
                    {quota.limit == null
                      ? ` / ${t('org.unlimited')}`
                      : ` / ${quota.limit}`}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {notice && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-[#1F2937] px-4 py-2 text-[12.5px] text-white shadow-md">
          {notice}
        </div>
      )}
    </div>
  );
}

export function InviteAcceptPage({ token }: { token: string }) {
  const { t } = useTranslation();
  const actor = useAuthStore((s) => s.actor);
  const loadingAuth = useAuthStore((s) => s.loading);
  const registered = actor?.type === 'user';
  const [preview, setPreview] = useState<{
    orgId: string;
    orgName: string;
    email: string;
    role: 'admin' | 'member';
    expiresAt: string;
    accepted: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api
      .getInvite(token)
      .then(setPreview)
      .catch((err) => setError(translateCaughtError(err, 'org.inviteInvalid')));
  }, [token]);

  const handleAccept = async () => {
    if (!registered) {
      navigate(`/login?returnTo=${encodeURIComponent(`/invites/${token}`)}`);
      return;
    }
    setBusy(true);
    try {
      const org = await api.acceptInvite(token);
      navigate(orgWorkspacePath(org.id));
    } catch (err) {
      setError(translateCaughtError(err, 'org.acceptFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] px-4">
      <div className="w-full max-w-md rounded-xl border border-[#E5E7EB] bg-white p-6">
        <h1 className="text-[18px] font-semibold text-[#111827]">
          {t('org.acceptTitle')}
        </h1>
        {error ? (
          <p className="mt-3 text-[13px] text-[#DC2626]">{error}</p>
        ) : !preview || loadingAuth ? (
          <p className="mt-3 text-[13px] text-[#6B7280]">{t('common.loading')}</p>
        ) : (
          <>
            <p className="mt-3 text-[13px] text-[#4B5563]">
              {t('org.acceptHint', {
                org: preview.orgName,
                email: preview.email,
              })}
            </p>
            <button
              type="button"
              disabled={busy || preview.accepted}
              onClick={() => void handleAccept()}
              className="mt-5 h-9 rounded-lg bg-[#2563EB] px-4 text-[13px] font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              {preview.accepted ? t('org.alreadyAccepted') : t('org.accept')}
            </button>
            <div className="mt-3">
              <Link to={WORKSPACE_PATH} className="text-[12.5px] text-[#6B7280]">
                {t('settings.backToWorkspace')}
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
