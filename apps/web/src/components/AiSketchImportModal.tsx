import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertCircle,
  Check,
  FileText,
  ImageUp,
  Loader2,
  RefreshCw,
  ScanLine,
  Upload,
  X,
} from 'lucide-react';
import {
  enabledDiagramTypes,
  looksLikeMermaidFlowchart,
  serializeDiagramToSvg,
  systemString,
  TEXT_FLOWCHART_MAX_CHARS,
  TEXT_FLOWCHART_MIN_CHARS,
  type DiagramType,
  type FlowEdgeModel,
  type FlowNodeModel,
  type NormalizedSketchResult,
} from '@looma/shared';
import { DiagramTypeIcon } from './DiagramTypeIcon';
import { readLastDiagramType, rememberDiagramType } from './CreateDiagramDialog';
import { useTranslation } from 'react-i18next';
import i18n, { currentLocale } from '../i18n';
import { translateCaughtError } from '../i18n/errors';
import { api, ApiError } from '../lib/api';
import { Link } from '../lib/router';
import { UnderlineTabs } from './UnderlineTabs';

interface AiSketchImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'editor' | 'workspace';
  docId?: string;
  shareToken?: string | null;
  workspaceType?: 'personal' | 'organization';
  workspaceId?: string;
  diagramType?: DiagramType;
  hasExistingNodes?: boolean;
  onApply: (payload: {
    title: string;
    nodes: FlowNodeModel[];
    edges: FlowEdgeModel[];
    insertMode: 'append' | 'replace';
    diagramType: DiagramType;
  }) => Promise<void> | void;
}

async function waitForSketchJob(
  jobId: string,
  signal: AbortSignal,
): Promise<NormalizedSketchResult & { model: string }> {
  const started = Date.now();
  while (!signal.aborted) {
    const job = await api.getSketchJob(jobId, signal);
    if (job.status === 'completed' && job.result) {
      return job.result;
    }
    if (job.status === 'failed') {
      throw new ApiError(
        502,
        job.error?.code || 'AI_RECOGNITION_FAILED',
        job.error?.message || 'AI_RECOGNITION_FAILED',
      );
    }
    if (job.status === 'missing') {
      throw new ApiError(404, 'NOT_FOUND', 'AI_RECOGNITION_FAILED');
    }
    if (Date.now() - started > 170_000) {
      throw new ApiError(504, 'AI_TIMEOUT', 'AI_TIMEOUT');
    }
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => resolve(), 1200);
      const onAbort = () => {
        window.clearTimeout(timer);
        reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
      };
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }
  throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
}

interface PreparedImage {
  dataUrl: string;
  fileName: string;
  width: number;
  height: number;
  sizeKB: number;
}

const MAX_EDGE_PX = 1600;
const ACCEPTED_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);

function compressImageFile(file: File): Promise<PreparedImage> {
  return new Promise((resolve, reject) => {
    if (!ACCEPTED_TYPES.has(file.type)) {
      reject(new Error(i18n.t('ai.typeInvalid')));
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      reject(new Error(i18n.t('ai.fileTooLarge')));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error(i18n.t('ai.readFailed')));
    reader.onload = () => {
      const srcUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error(i18n.t('ai.decodeFailed')));
      img.onload = () => {
        const origW = img.naturalWidth || img.width;
        const origH = img.naturalHeight || img.height;
        const longest = Math.max(origW, origH);
        const scale = longest > MAX_EDGE_PX ? MAX_EDGE_PX / longest : 1;
        const targetW = Math.max(1, Math.round(origW * scale));
        const targetH = Math.max(1, Math.round(origH * scale));

        // Keep small crisp PNG screenshots unmodified when already compact
        if (
          scale === 1 &&
          file.type === 'image/png' &&
          file.size <= 650 * 1024
        ) {
          resolve({
            dataUrl: srcUrl,
            fileName: file.name || i18n.t('ai.clipboardPng'),
            width: origW,
            height: origH,
            sizeKB: Math.max(1, Math.round(file.size / 1024)),
          });
          return;
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error(i18n.t('ai.compressUnsupported')));
          return;
        }
        // Fill white background so transparent PNGs convert cleanly to JPEG
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const outMime = file.type === 'image/png' && targetW * targetH < 1_000_000
          ? 'image/png'
          : 'image/jpeg';
        const dataUrl = canvas.toDataURL(
          outMime,
          outMime === 'image/jpeg' ? 0.88 : undefined,
        );
        const b64Len = (dataUrl.split(',')[1] || '').length;
        const sizeKB = Math.max(1, Math.round((b64Len * 3) / 4 / 1024));
        resolve({
          dataUrl,
          fileName: file.name || i18n.t('ai.clipboardJpg'),
          width: targetW,
          height: targetH,
          sizeKB,
        });
      };
      img.src = srcUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function AiSketchImportModal({
  open,
  onOpenChange,
  mode,
  docId,
  shareToken,
  workspaceType,
  workspaceId,
  diagramType,
  hasExistingNodes = false,
  onApply,
}: AiSketchImportModalProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [source, setSource] = useState<'image' | 'text'>('image');
  const [prepared, setPrepared] = useState<PreparedImage | null>(null);
  const [textContent, setTextContent] = useState('');
  const [hint, setHint] = useState('');
  const [recognizing, setRecognizing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<(NormalizedSketchResult & { model: string }) | null>(null);
  const [docTitleDraft, setDocTitleDraft] = useState('');
  const [insertMode, setInsertMode] = useState<'append' | 'replace'>('append');
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [selectedType, setSelectedType] = useState<DiagramType>(diagramType ?? 'flowchart');
  const typeOptions = useMemo(() => {
    const types = enabledDiagramTypes().filter((item) => item.features.aiDiagram);
    return [...types].sort((a, b) => {
      if (a.id === 'whiteboard') return -1;
      if (b.id === 'whiteboard') return 1;
      return 0;
    });
  }, []);
  const activeType = mode === 'editor' ? (diagramType ?? 'flowchart') : selectedType;

  // Cleanup in-flight request on close/unmount
  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      setRecognizing(false);
      setApplying(false);
      setDragOver(false);
      setAiConfigured(null);
      setSource('image');
      setSelectedType(diagramType ?? readLastDiagramType());
      return;
    }
    void api
      .getAiStatus()
      .then((status) => setAiConfigured(status.configured))
      .catch(() => setAiConfigured(false));
  }, [open, diagramType]);

  const handleSelectFile = useCallback(async (file: File | null | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setResult(null);
    try {
      const next = await compressImageFile(file);
      setSource('image');
      setPrepared(next);
    } catch (err) {
      setErrorMsg(translateCaughtError(err, 'ai.processFailed'));
    }
  }, []);

  // Support Ctrl/Cmd + V clipboard paste when modal is open
  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void handleSelectFile(file);
            return;
          }
        }
      }
      const pastedText = e.clipboardData?.getData('text/plain')?.trim();
      if (pastedText) {
        const target = e.target as HTMLElement | null;
        const typingInField =
          target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement;
        if (!typingInField) {
          e.preventDefault();
          setSource('text');
          setTextContent(pastedText.slice(0, TEXT_FLOWCHART_MAX_CHARS));
          setResult(null);
          setErrorMsg(null);
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open, handleSelectFile]);

  const trimmedText = textContent.trim();
  const textReady = trimmedText.length >= TEXT_FLOWCHART_MIN_CHARS;
  const mermaidReady =
    activeType === 'flowchart' && textReady && looksLikeMermaidFlowchart(trimmedText);
  const canStart =
    source === 'image'
      ? Boolean(prepared) && aiConfigured !== false
      : textReady && (aiConfigured !== false || mermaidReady);

  const handleRecognize = async () => {
    if (recognizing) return;
    if (source === 'image' && !prepared) return;
    if (source === 'text' && !textReady) {
      setErrorMsg(t('ai.textTooShort'));
      return;
    }
    if (aiConfigured === false && !(source === 'text' && mermaidReady)) {
      setErrorMsg(t('ai.notConfigured'));
      return;
    }
    setErrorMsg(null);
    setRecognizing(true);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const submitted = await api.generateFlowchart(
        source === 'image'
          ? {
              source: 'image',
              imageDataUrl: prepared!.dataUrl,
              docId,
              shareToken,
              workspaceType,
              workspaceId,
              hint: hint.trim() || undefined,
              detailLevel: 'high',
              diagramType: activeType,
            }
          : {
              source: 'text',
              content: trimmedText,
              docId,
              shareToken,
              workspaceType,
              workspaceId,
              hint: hint.trim() || undefined,
              diagramType: activeType,
            },
        controller.signal,
      );
      const recognized =
        'jobId' in submitted
          ? await waitForSketchJob(submitted.jobId, controller.signal)
          : submitted;
      setResult(recognized);
      setDocTitleDraft(recognized.title || systemString(currentLocale(), 'aiDocTitle'));
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      setErrorMsg(translateCaughtError(err, 'ai.recognizeFailed'));
    } finally {
      setRecognizing(false);
      abortRef.current = null;
    }
  };

  const handleCancelRecognize = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRecognizing(false);
  };

  const handleConfirmApply = async () => {
    if (!result || applying) return;
    setApplying(true);
    setErrorMsg(null);
    try {
      if (mode === 'workspace') rememberDiagramType(activeType);
      await onApply({
        title:
          docTitleDraft.trim() ||
          result.title ||
          systemString(currentLocale(), 'aiDocTitle'),
        nodes: result.nodes,
        edges: result.edges,
        insertMode: hasExistingNodes ? insertMode : 'append',
        diagramType: activeType,
      });
      // Reset for next open
      setPrepared(null);
      setTextContent('');
      setResult(null);
      setHint('');
      setSource('image');
      onOpenChange(false);
    } catch (err) {
      setErrorMsg(
        translateCaughtError(err, 'ai.applyFailed'),
      );
    } finally {
      setApplying(false);
    }
  };

  const previewSvg = useMemo(() => {
    if (!result || result.nodes.length === 0) return null;
    return serializeDiagramToSvg(result.nodes, result.edges, {
      scope: 'all',
      background: 'white',
      padding: 24,
    }).svg;
  }, [result]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/25 backdrop-blur-[1px] z-50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[780px] max-w-[94vw] max-h-[90vh] overflow-y-auto bg-white border border-[#E5E7EB] rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.12)] p-5 z-50">
          {/* Header */}
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                <ScanLine className="w-4 h-4" />
              </div>
              <Dialog.Title className="text-[15px] font-semibold text-[#111827]">
                {mode === 'workspace' ? t('ai.workspaceTitle') : t('ai.editorTitle')}
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="p-1 rounded text-[#9CA3AF] hover:text-[#4B5563]"
              >
                <X className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>
          <p className="text-[12.5px] text-[#6B7280] mb-4 leading-relaxed">
            {mode === 'workspace' ? t('ai.intro') : t('ai.editorIntro')}
          </p>
          {mode === 'workspace' ? (
            <div className="mb-4">
              <div className="text-[12px] text-[#6B7280] mb-2">{t('ai.chooseType')}</div>
              <div className="flex flex-col gap-1.5 max-h-[220px] overflow-y-auto pr-0.5">
                {typeOptions.map((item) => {
                  const active = selectedType === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedType(item.id);
                        setResult(null);
                      }}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left ${
                        active
                          ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1F2937]'
                          : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]'
                      }`}
                    >
                      <DiagramTypeIcon type={item.id} />
                      <span className="text-[12.5px] font-medium text-[#111827]">
                        {t(`diagramType.${item.id}`)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mb-4 text-[12.5px] text-[#6B7280]">
              {t('ai.currentType', { type: t(`diagramType.${activeType}`) })}
            </div>
          )}

          {aiConfigured === false && (
            <div className="mb-4 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12.5px] text-[#92400E]">
              <p>{t('ai.notConfigured')}</p>
              <Link
                to="/settings/models"
                className="mt-1 inline-block font-medium text-[#1D4ED8] hover:underline"
              >
                {t('ai.goToSettings')}
              </Link>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleSelectFile(f);
            }}
          />

          {/* Step 1: Upload & Hint (or compact re-upload when result exists) */}
          {!result ? (
            <div className="space-y-3.5">
              <UnderlineTabs
                value={source}
                onChange={(next) => {
                  setSource(next);
                  setErrorMsg(null);
                }}
                items={[
                  {
                    id: 'image',
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <ImageUp className="w-3.5 h-3.5" />
                        {t('ai.tabImage')}
                      </span>
                    ),
                  },
                  {
                    id: 'text',
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5" />
                        {t('ai.tabText')}
                      </span>
                    ),
                  },
                ]}
              />

              {source === 'text' ? (
                <div className="relative">
                  <textarea
                    value={textContent}
                    maxLength={TEXT_FLOWCHART_MAX_CHARS}
                    disabled={recognizing}
                    onChange={(e) => setTextContent(e.target.value)}
                    placeholder={t('ai.textPlaceholder')}
                    className="w-full min-h-[180px] px-3 py-2.5 text-[12.5px] leading-relaxed border border-[#E5E7EB] focus:border-[#2563EB] rounded-xl outline-none bg-white disabled:bg-[#F9FAFB] resize-y"
                  />
                  {recognizing && (
                    <div className="absolute inset-0 rounded-xl bg-white/80 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2.5">
                      <Loader2 className="w-6 h-6 text-[#2563EB] animate-spin" />
                      <div className="text-[13px] font-medium text-[#1F2937]">
                        {t('ai.generating')}
                      </div>
                      <div className="text-[11.5px] text-[#6B7280]">
                        {t('ai.recognizingHint')}
                      </div>
                    </div>
                  )}
                  <div className="mt-1 flex items-center justify-between text-[11.5px] text-[#9CA3AF]">
                    <span>{mermaidReady ? t('ai.mermaidHint') : t('ai.textHint')}</span>
                    <span>
                      {trimmedText.length}/{TEXT_FLOWCHART_MAX_CHARS}
                    </span>
                  </div>
                </div>
              ) : !prepared ? (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    const file = e.dataTransfer.files?.[0];
                    void handleSelectFile(file);
                  }}
                  className={`rounded-xl border border-dashed p-8 text-center cursor-pointer transition ${
                    dragOver
                      ? 'border-[#2563EB] bg-[#EFF6FF]/60'
                      : 'border-[#D1D5DB] bg-[#FAFAFA] hover:border-[#9CA3AF] hover:bg-[#F3F4F6]/60'
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-white border border-[#E5E7EB] text-[#4B5563] mx-auto flex items-center justify-center mb-3 shadow-2xs">
                    <ImageUp className="w-5 h-5" />
                  </div>
                  <p className="text-[13.5px] font-medium text-[#1F2937]">
                    {t('ai.dropTitle')}
                  </p>
                  <p className="text-[12px] text-[#9CA3AF] mt-1">
                    {t('ai.dropHint')}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] overflow-hidden">
                  <div className="h-52 flex items-center justify-center p-3 bg-[#FAFAFA] relative">
                    <img
                      src={prepared.dataUrl}
                      alt={t('ai.previewAlt')}
                      className="max-h-full max-w-full object-contain rounded border border-[#E5E7EB] bg-white"
                    />
                    {recognizing && (
                      <div className="absolute inset-0 bg-white/80 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2.5">
                        <Loader2 className="w-6 h-6 text-[#2563EB] animate-spin" />
                        <div className="text-[13px] font-medium text-[#1F2937]">
                          {t('ai.recognizing')}
                        </div>
                        <div className="text-[11.5px] text-[#6B7280]">
                          {t('ai.recognizingHint')}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="px-3 py-2 bg-white border-t border-[#E5E7EB] flex items-center justify-between text-[12px] text-[#6B7280]">
                    <span className="truncate max-w-[260px]">
                      {prepared.fileName} · {prepared.width}×{prepared.height} ({prepared.sizeKB} KB)
                    </span>
                    <button
                      type="button"
                      disabled={recognizing}
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[#2563EB] hover:underline font-medium flex items-center gap-1 disabled:opacity-40"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {t('ai.replaceImage')}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[12px] font-medium text-[#4B5563] mb-1">
                  {t('ai.hintLabel')}
                </label>
                <input
                  type="text"
                  maxLength={240}
                  disabled={recognizing}
                  value={hint}
                  onChange={(e) => setHint(e.target.value)}
                  placeholder={t('ai.hintPlaceholder')}
                  className="w-full h-9 px-3 text-[12.5px] border border-[#E5E7EB] focus:border-[#2563EB] rounded-lg outline-none bg-white disabled:bg-[#F9FAFB]"
                />
              </div>

              {errorMsg && (
                <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-[12.5px] text-[#B91C1C] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                {recognizing ? (
                  <button
                    type="button"
                    onClick={handleCancelRecognize}
                    className="h-9 px-4 rounded-lg border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] text-[13px] font-medium"
                  >
                    {t('ai.cancelRecognize')}
                  </button>
                ) : (
                  <>
                    <Dialog.Close asChild>
                      <button
                        type="button"
                        className="h-9 px-3.5 rounded-lg border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] text-[13px]"
                      >
                        {t('common.close')}
                      </button>
                    </Dialog.Close>
                    <button
                      type="button"
                      disabled={!canStart}
                      onClick={() => void handleRecognize()}
                      className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium flex items-center gap-1.5 disabled:opacity-40 transition"
                    >
                      <ScanLine className="w-4 h-4" />
                      {source === 'text' ? t('ai.startGenerate') : t('ai.start')}
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            /* Step 2: Side-by-side Preview & Confirm */
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Original Sketch */}
                <div className="rounded-xl border border-[#E5E7EB] overflow-hidden flex flex-col">
                  <div className="px-3 py-1.5 bg-[#F9FAFB] border-b border-[#E5E7EB] text-[11.5px] font-medium text-[#6B7280] flex items-center justify-between">
                    <span>{source === 'text' ? t('ai.originalText') : t('ai.original')}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setResult(null);
                        setErrorMsg(null);
                      }}
                      className="text-[#2563EB] hover:underline"
                    >
                      {t('ai.back')}
                    </button>
                  </div>
                  <div className="h-60 bg-[#FAFAFA] flex items-center justify-center p-2.5 overflow-hidden">
                    {source === 'text' ? (
                      <pre className="w-full h-full overflow-auto whitespace-pre-wrap text-left text-[12px] leading-relaxed text-[#374151] px-1">
                        {trimmedText}
                      </pre>
                    ) : prepared ? (
                      <img
                        src={prepared.dataUrl}
                        alt={t('ai.originalAlt')}
                        className="max-h-full max-w-full object-contain rounded"
                      />
                    ) : null}
                  </div>
                </div>

                {/* Vector SVG Preview */}
                <div className="rounded-xl border border-[#BFDBFE] overflow-hidden flex flex-col">
                  <div className="px-3 py-1.5 bg-[#EFF6FF] border-b border-[#BFDBFE] text-[11.5px] font-medium text-[#1D4ED8] flex items-center justify-between">
                    <span>{t('ai.vectorPreview')}</span>
                    <span>
                      {t('ai.stats', {
                        nodes: result.stats.nodeCount,
                        edges: result.stats.edgeCount,
                      })}
                      {result.stats.frameCount > 0
                        ? t('ai.frames', { count: result.stats.frameCount })
                        : ''}
                    </span>
                  </div>
                  <div
                    className="h-60 bg-[#FAFAFA] flex items-center justify-center p-2.5 overflow-hidden"
                    style={{
                      backgroundImage:
                        'radial-gradient(#D8DCE2 1px, transparent 1px)',
                      backgroundSize: '14px 14px',
                    }}
                  >
                    {previewSvg ? (
                      <div
                        className="w-full h-full flex items-center justify-center [&>svg]:max-w-full [&>svg]:max-h-full [&>svg]:w-auto [&>svg]:h-auto"
                        dangerouslySetInnerHTML={{ __html: previewSvg }}
                      />
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Summary & Mode Options */}
              <div className="rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] px-3.5 py-2.5 space-y-2.5">
                <p className="text-[12.5px] text-[#374151] leading-relaxed">
                  {result.summary}
                </p>

                {mode === 'workspace' ? (
                  <div className="flex items-center gap-2 pt-1">
                    <label className="text-[12px] text-[#6B7280] shrink-0">
                      {t('ai.docTitle')}
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={docTitleDraft}
                      onChange={(e) => setDocTitleDraft(e.target.value)}
                      className="flex-1 h-8 px-2.5 text-[12.5px] bg-white border border-[#E5E7EB] focus:border-[#2563EB] rounded-md outline-none"
                    />
                  </div>
                ) : hasExistingNodes ? (
                  <div className="flex flex-wrap items-end justify-between gap-2 pt-1">
                    <span className="pb-2 text-[12px] text-[#6B7280]">{t('ai.insertMode')}</span>
                    <UnderlineTabs
                      value={insertMode}
                      onChange={setInsertMode}
                      items={[
                        { id: 'append', label: t('ai.append') },
                        { id: 'replace', label: t('ai.replace') },
                      ]}
                    />
                  </div>
                ) : null}
              </div>

              {errorMsg && (
                <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-[12.5px] text-[#B91C1C] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={recognizing || applying}
                  onClick={() => void handleRecognize()}
                  className="h-9 px-3 rounded-lg border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] text-[12.5px] flex items-center gap-1.5 disabled:opacity-40"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${recognizing ? 'animate-spin' : ''}`}
                  />
                  {source === 'text' ? t('ai.regenerate') : t('ai.rerecognize')}
                </button>
                <div className="flex items-center gap-2">
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      disabled={applying}
                      className="h-9 px-3.5 rounded-lg border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] text-[13px]"
                    >
                      {t('common.cancel')}
                    </button>
                  </Dialog.Close>
                  <button
                    type="button"
                    disabled={applying || recognizing}
                    onClick={() => void handleConfirmApply()}
                    className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium flex items-center gap-1.5 disabled:opacity-40 transition"
                  >
                    {applying ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                    {mode === 'workspace'
                      ? t('ai.createDoc')
                      : insertMode === 'replace' && hasExistingNodes
                        ? t('ai.replaceCanvas')
                        : t('ai.apply')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
