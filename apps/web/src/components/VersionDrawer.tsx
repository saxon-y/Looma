import React, { useEffect, useState } from 'react';
import { Clock, Eye, Plus, RotateCcw, X } from 'lucide-react';
import {
  hasMinRole,
  SYSTEM_RESTORE_BACKUP_LABELS,
  type EffectiveRole,
  type VersionSnapshotDTO,
} from '@looma/shared';
import { useTranslation } from 'react-i18next';
import { formatDateTime, formatTime } from '../i18n/format';
import { api } from '../lib/api';
import { useEditorStore } from '../stores/useEditorStore';

interface VersionDrawerProps {
  open: boolean;
  onClose: () => void;
  docId: string;
  shareToken: string | null;
  myRole: EffectiveRole;
}

export function VersionDrawer({
  open,
  onClose,
  docId,
  shareToken,
  myRole,
}: VersionDrawerProps) {
  const { t } = useTranslation();
  const showToast = useEditorStore((s) => s.showToast);
  const canEdit = hasMinRole(myRole, 'editor');

  const displayLabel = (label: string, isAuto: boolean, createdAt: string) => {
    if (isAuto) return t('versions.autoSnapshot', { time: formatTime(createdAt) });
    if (SYSTEM_RESTORE_BACKUP_LABELS.has(label)) return t('versions.restoreBackup');
    return label;
  };

  const [versions, setVersions] = useState<VersionSnapshotDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [label, setLabel] = useState('');
  const [creating, setCreating] = useState(false);
  const [preview, setPreview] = useState<{
    id: string;
    label: string;
    nodeCount: number;
    edgeCount: number;
    previewSvg: string;
  } | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const loadVersions = async () => {
    setLoading(true);
    try {
      const list = await api.listVersions(docId, shareToken);
      setVersions(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setPreview(null);
      void loadVersions();
    }
  }, [open, docId, shareToken]);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || creating) return;
    setCreating(true);
    try {
      const created = await api.createVersion(docId, label.trim(), shareToken);
      setVersions((prev) => [created, ...prev]);
      setLabel('');
      showToast(t('versions.saved', { label: created.label }));
    } finally {
      setCreating(false);
    }
  };

  const handlePreview = async (verId: string) => {
    const res = await api.previewVersion(docId, verId, shareToken);
    setPreview(res);
  };

  const handleRestore = async (ver: VersionSnapshotDTO) => {
    setRestoringId(ver.id);
    try {
      await api.restoreVersion(docId, ver.id, shareToken);
      showToast(
        t('versions.restored', {
          label: displayLabel(ver.label, ver.isAuto, ver.createdAt),
        }),
      );
      onClose();
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 w-[340px] bg-white border-l border-[#E5E7EB] shadow-[0_0_28px_rgba(0,0,0,0.08)] z-40 flex flex-col">
      <div className="h-[52px] px-4 border-b border-[#E5E7EB] flex items-center justify-between">
        <div className="flex items-center gap-2 text-[14px] font-semibold text-[#111827]">
          <Clock className="w-4 h-4 text-[#6B7280]" />
          {t('versions.title')}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded text-[#9CA3AF] hover:text-[#4B5563] hover:bg-[#F3F4F6]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {canEdit && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="p-3 border-b border-[#F3F4F6] flex gap-1.5"
        >
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={t('versions.placeholder')}
            maxLength={80}
            className="flex-1 h-8 px-2.5 text-[12.5px] border border-[#E5E7EB] focus:border-[#2563EB] rounded-md outline-none"
          />
          <button
            type="submit"
            disabled={!label.trim() || creating}
            className="h-8 px-2.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12px] flex items-center gap-1 disabled:opacity-40 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('versions.save')}
          </button>
        </form>
      )}

      {preview && (
        <div className="p-3 border-b border-[#E5E7EB] bg-[#FAFAFA]">
          <div className="flex items-center justify-between text-[12px] mb-2">
            <span className="font-medium text-[#1F2937] truncate">
              {t('versions.preview', { label: preview.label })}
            </span>
            <span className="text-[11px] text-[#6B7280] shrink-0">
              {t('versions.stats', {
                nodes: preview.nodeCount,
                edges: preview.edgeCount,
              })}
            </span>
          </div>
          <div
            className="w-full h-36 bg-white border border-[#E5E7EB] rounded-lg overflow-hidden flex items-center justify-center p-2 [&>svg]:max-w-full [&>svg]:max-h-full [&>svg]:w-auto [&>svg]:h-auto"
            dangerouslySetInnerHTML={{ __html: preview.previewSvg }}
          />
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {loading ? (
          <div className="py-10 text-center text-[12.5px] text-[#9CA3AF]">
            {t('versions.loading')}
          </div>
        ) : versions.length === 0 ? (
          <div className="py-10 text-center text-[12.5px] text-[#9CA3AF]">
            {t('versions.empty')}
          </div>
        ) : (
          versions.map((v) => (
            <div
              key={v.id}
              className={`p-3 rounded-lg border text-[12.5px] transition ${
                preview?.id === v.id
                  ? 'border-[#2563EB] bg-[#F8FAFF]'
                  : 'border-[#E5E7EB] hover:border-[#CBD5E1]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#1F2937] truncate">
                  {displayLabel(v.label, v.isAuto, v.createdAt)}
                </span>
                <span
                  className={`text-[10.5px] px-1.5 py-0.5 rounded shrink-0 ${
                    v.isAuto
                      ? 'bg-[#F3F4F6] text-[#6B7280]'
                      : 'bg-[#EFF6FF] text-[#2563EB]'
                  }`}
                >
                  {v.isAuto ? t('versions.auto') : t('versions.milestone')}
                </span>
              </div>
              <div className="mt-1 text-[11.5px] text-[#6B7280]">
                {v.createdByName} · {formatDateTime(v.createdAt)}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handlePreview(v.id)}
                  className="text-[11.5px] px-2 py-1 rounded border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#4B5563] flex items-center gap-1"
                >
                  <Eye className="w-3 h-3" />
                  {t('versions.previewAction')}
                </button>
                {canEdit && (
                  <button
                    type="button"
                    disabled={restoringId === v.id}
                    onClick={() => void handleRestore(v)}
                    className="text-[11.5px] px-2 py-1 rounded border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#2563EB] flex items-center gap-1 disabled:opacity-40"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {restoringId === v.id ? t('versions.restoring') : t('versions.restore')}
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
