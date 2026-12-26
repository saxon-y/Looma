import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  SETTINGS_PATH,
  SETTINGS_SECTIONS,
  WORKSPACE_PATH,
  settingsSectionFromPath,
  type AiModelDTO,
} from '@looma/shared';
import { AiModelFormModal } from '../components/AiModelFormModal';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { translateCaughtError } from '../i18n/errors';
import { api } from '../lib/api';
import { Link, navigate, useLocation } from '../lib/router';
import { useAuthStore } from '../stores/useAuthStore';

function ToggleSwitch({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-10 rounded-full transition ${
        checked ? 'bg-[#2563EB]' : 'bg-[#D1D5DB]'
      } disabled:opacity-50`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition ${
          checked ? 'left-[18px]' : 'left-0.5'
        }`}
      />
    </button>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const actor = useAuthStore((s) => s.actor);
  const loading = useAuthStore((s) => s.loading);
  const registered = actor?.type === 'user';
  const section = settingsSectionFromPath(location.pathname) ?? SETTINGS_SECTIONS[0];

  const [models, setModels] = useState<AiModelDTO[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AiModelDTO | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2400);
  };

  const refresh = useCallback(async () => {
    setListLoading(true);
    try {
      setModels(await api.listAiModels());
    } catch (err) {
      showNotice(translateCaughtError(err, 'settings.loadFailed'));
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!registered) {
      navigate(`/login?returnTo=${encodeURIComponent(location.pathname)}`, true);
    }
  }, [loading, registered, location.pathname]);

  useEffect(() => {
    if (location.pathname === SETTINGS_PATH || location.pathname === `${SETTINGS_PATH}/`) {
      navigate('/settings/models', true);
    }
  }, [location.pathname]);

  useEffect(() => {
    if (registered && section.id === 'models') {
      void refresh();
    }
  }, [registered, section.id, refresh]);

  const enabledCount = models.filter((item) => item.enabled).length;

  const handleToggle = async (model: AiModelDTO, next: boolean) => {
    if (next && !model.enabled && enabledCount >= 2) {
      showNotice(t('errors.AI_MODEL_LIMIT'));
      return;
    }
    setBusyId(model.id);
    try {
      if (next) await api.enableAiModel(model.id);
      else await api.disableAiModel(model.id);
      await refresh();
    } catch (err) {
      showNotice(translateCaughtError(err, 'settings.saveFailed'));
    } finally {
      setBusyId(null);
    }
  };

  if (loading || !registered) {
    return (
      <div className="flex min-h-screen items-center justify-center text-[13px] text-[#6B7280]">
        {t('common.loading')}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#1F2937]">
      <header className="sticky top-0 z-20 flex min-h-[58px] flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] bg-white px-4 py-2 sm:px-6">
        <div className="flex items-center gap-3">
          <Link to={WORKSPACE_PATH} className="flex items-center gap-2.5">
            <img src="/logo.png" alt="Looma" className="h-7 w-7 rounded-md object-contain" />
            <span className="text-[16px] font-semibold tracking-tight text-[#111827]">Looma</span>
          </Link>
          <span className="text-[#D1D5DB]">/</span>
          <span className="flex items-center gap-1.5 text-[13px] text-[#4B5563]">
            <Settings className="h-4 w-4" />
            {t('settings.title')}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <Link
            to={WORKSPACE_PATH}
            className="flex h-8 items-center rounded-md border border-[#E5E7EB] px-3 text-[12.5px] text-[#374151] hover:bg-[#F9FAFB]"
          >
            {t('settings.backToWorkspace')}
          </Link>
        </div>
      </header>

      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:flex-row sm:px-6 sm:py-8">
        <aside className="w-full shrink-0 sm:w-52">
          <p className="mb-2 px-2 text-[11px] font-medium uppercase tracking-wide text-[#9CA3AF]">
            {t('settings.menu')}
          </p>
          <nav className="flex gap-1 overflow-x-auto sm:block sm:space-y-1">
            {SETTINGS_SECTIONS.map((item) => (
              <Link
                key={item.id}
                to={item.path}
                className={`block shrink-0 rounded-md px-3 py-2 text-[13px] ${
                  section.id === item.id
                    ? 'bg-[#1F2937] text-white'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6]'
                }`}
              >
                {t(`settings.sections.${item.id}`)}
              </Link>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 flex-1">
          {notice && (
            <div className="mb-4 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12.5px] text-[#92400E]">
              {notice}
            </div>
          )}

          {section.id === 'general' && (
            <div className="rounded-xl border border-[#E5E7EB] bg-white p-6">
              <h1 className="text-[18px] font-semibold text-[#111827]">
                {t('settings.sections.general')}
              </h1>
              <p className="mt-2 text-[13px] text-[#6B7280]">{t('settings.comingSoon')}</p>
            </div>
          )}

          {section.id === 'models' && (
            <div>
              <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h1 className="text-[18px] font-semibold text-[#111827]">
                    {t('settings.modelsTitle')}
                  </h1>
                  <p className="mt-1 text-[13px] text-[#6B7280]">{t('settings.modelsHint')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setFormOpen(true);
                  }}
                  className="flex h-9 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 text-[13px] font-medium text-white hover:bg-[#1D4ED8]"
                >
                  <Plus className="h-4 w-4" />
                  {t('settings.addModel')}
                </button>
              </div>

              {listLoading ? (
                <p className="text-[13px] text-[#6B7280]">{t('common.loading')}</p>
              ) : models.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-white px-6 py-12 text-center">
                  <p className="text-[14px] font-medium text-[#111827]">{t('settings.emptyTitle')}</p>
                  <p className="mt-1 text-[13px] text-[#6B7280]">{t('settings.emptyHint')}</p>
                </div>
              ) : (
                <div className="grid gap-3">
                  {models.map((model) => (
                    <article
                      key={model.id}
                      className="rounded-xl border border-[#E5E7EB] bg-white p-4"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-[15px] font-semibold text-[#111827]">{model.name}</h2>
                            <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[11px] text-[#4B5563]">
                              {t(`settings.providers.${model.provider}`)}
                            </span>
                            {model.role === 'primary' && (
                              <span className="rounded-full bg-[#DBEAFE] px-2 py-0.5 text-[11px] text-[#1D4ED8]">
                                {t('settings.rolePrimary')}
                              </span>
                            )}
                            {model.role === 'backup' && (
                              <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] text-[#92400E]">
                                {t('settings.roleBackup')}
                              </span>
                            )}
                          </div>
                          <p className="mt-2 truncate text-[12.5px] text-[#6B7280]">
                            {model.modelId} · {model.apiBaseUrl}
                          </p>
                          <p className="mt-1 text-[12.5px] text-[#9CA3AF]">
                            {t('settings.keyMasked', { key: model.apiKeyMasked })}
                          </p>
                        </div>
                        <ToggleSwitch
                          checked={model.enabled}
                          disabled={busyId === model.id}
                          label={t('settings.toggle')}
                          onChange={(next) => void handleToggle(model, next)}
                        />
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(model);
                            setFormOpen(true);
                          }}
                          className="h-8 rounded-md border border-[#E5E7EB] px-2.5 text-[12.5px] text-[#374151] hover:bg-[#F9FAFB]"
                        >
                          {t('settings.edit')}
                        </button>
                        {model.role === 'backup' && (
                          <button
                            type="button"
                            onClick={() =>
                              void api
                                .setPrimaryAiModel(model.id)
                                .then(() => refresh())
                                .catch((err) =>
                                  showNotice(translateCaughtError(err, 'settings.saveFailed')),
                                )
                            }
                            className="h-8 rounded-md border border-[#E5E7EB] px-2.5 text-[12.5px] text-[#374151] hover:bg-[#F9FAFB]"
                          >
                            {t('settings.makePrimary')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void api
                              .deleteAiModel(model.id)
                              .then(() => refresh())
                              .catch((err) =>
                                showNotice(translateCaughtError(err, 'settings.saveFailed')),
                              )
                          }
                          className="h-8 rounded-md border border-[#FECACA] px-2.5 text-[12.5px] text-[#B91C1C] hover:bg-[#FEF2F2]"
                        >
                          {t('settings.delete')}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      <AiModelFormModal
        open={formOpen}
        model={editing}
        onOpenChange={setFormOpen}
        onSaved={refresh}
      />
    </div>
  );
}
