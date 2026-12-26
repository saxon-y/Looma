import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  AI_MODEL_PRESETS,
  AI_MODEL_PROVIDERS,
  type AiModelDTO,
  type AiModelProvider,
} from '@looma/shared';
import { translateCaughtError } from '../i18n/errors';
import { api } from '../lib/api';

interface AiModelFormModalProps {
  open: boolean;
  model: AiModelDTO | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => Promise<void> | void;
}

export function AiModelFormModal({
  open,
  model,
  onOpenChange,
  onSaved,
}: AiModelFormModalProps) {
  const { t } = useTranslation();
  const editing = Boolean(model);
  const [name, setName] = useState('');
  const [provider, setProvider] = useState<AiModelProvider>('gemini');
  const [apiBaseUrl, setApiBaseUrl] = useState(AI_MODEL_PRESETS.gemini.defaultBaseUrl);
  const [modelId, setModelId] = useState(AI_MODEL_PRESETS.gemini.defaultModelId);
  const [apiKey, setApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (model) {
      setName(model.name);
      setProvider(model.provider);
      setApiBaseUrl(model.apiBaseUrl);
      setModelId(model.modelId);
      setApiKey('');
    } else {
      setName('');
      setProvider('gemini');
      setApiBaseUrl(AI_MODEL_PRESETS.gemini.defaultBaseUrl);
      setModelId(AI_MODEL_PRESETS.gemini.defaultModelId);
      setApiKey('');
    }
    setError(null);
  }, [open, model]);

  const applyProvider = (next: AiModelProvider) => {
    setProvider(next);
    const preset = AI_MODEL_PRESETS[next];
    if (!editing || !model) {
      setApiBaseUrl(preset.defaultBaseUrl);
      setModelId(preset.defaultModelId);
      if (!name.trim()) setName(t(`settings.providers.${next}`));
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (model) {
        await api.updateAiModel(model.id, {
          name,
          provider,
          apiBaseUrl,
          modelId,
          ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        });
      } else {
        await api.createAiModel({
          name,
          provider,
          apiBaseUrl,
          modelId,
          apiKey: apiKey.trim(),
        });
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(translateCaughtError(err, 'settings.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/30" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(520px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xl">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-[16px] font-semibold text-[#111827]">
                {editing ? t('settings.editModel') : t('settings.addModel')}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-[12.5px] text-[#6B7280]">
                {t('settings.formHint')}
              </Dialog.Description>
            </div>
            <Dialog.Close className="rounded-md p-1 text-[#6B7280] hover:bg-[#F3F4F6]">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          <form className="space-y-3" onSubmit={(event) => void handleSubmit(event)}>
            <label className="block text-[12.5px] text-[#374151]">
              {t('settings.fieldName')}
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#E5E7EB] px-3 text-[13px] outline-none focus:border-[#2563EB]"
                required
              />
            </label>

            <label className="block text-[12.5px] text-[#374151]">
              {t('settings.fieldProvider')}
              <select
                value={provider}
                onChange={(e) => applyProvider(e.target.value as AiModelProvider)}
                className="mt-1 h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-[13px] outline-none focus:border-[#2563EB]"
              >
                {AI_MODEL_PROVIDERS.map((item) => (
                  <option key={item} value={item}>
                    {t(`settings.providers.${item}`)}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[12.5px] text-[#374151]">
              {t('settings.fieldBaseUrl')}
              <input
                value={apiBaseUrl}
                onChange={(e) => setApiBaseUrl(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#E5E7EB] px-3 text-[13px] outline-none focus:border-[#2563EB]"
                required
              />
            </label>

            <label className="block text-[12.5px] text-[#374151]">
              {t('settings.fieldModelId')}
              <input
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#E5E7EB] px-3 text-[13px] outline-none focus:border-[#2563EB]"
                required
              />
            </label>

            <label className="block text-[12.5px] text-[#374151]">
              {t('settings.fieldApiKey')}
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  editing ? t('settings.apiKeyKeep') : t('settings.apiKeyPlaceholder')
                }
                className="mt-1 h-9 w-full rounded-md border border-[#E5E7EB] px-3 text-[13px] outline-none focus:border-[#2563EB]"
                required={!editing}
              />
            </label>

            {error && (
              <p className="text-[12.5px] text-[#B91C1C]">{error}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="h-9 rounded-md border border-[#E5E7EB] px-3 text-[13px] text-[#374151] hover:bg-[#F9FAFB]"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 rounded-md bg-[#2563EB] px-3 text-[13px] font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {saving ? t('common.loading') : t('common.save')}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
