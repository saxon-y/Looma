import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertCircle,
  Check,
  ImageUp,
  Loader2,
  RefreshCw,
  ScanLine,
  Upload,
  X,
} from 'lucide-react';
import {
  serializeDiagramToSvg,
  type FlowEdgeModel,
  type FlowNodeModel,
  type NormalizedSketchResult,
} from '@looma/shared';
import { api, ApiError } from '../lib/api';

interface AiSketchImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'editor' | 'workspace';
  docId?: string;
  shareToken?: string | null;
  hasExistingNodes?: boolean;
  onApply: (payload: {
    title: string;
    nodes: FlowNodeModel[];
    edges: FlowEdgeModel[];
    insertMode: 'append' | 'replace';
  }) => Promise<void> | void;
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
      reject(new Error('仅支持 PNG、JPEG 或 WebP 格式的图片'));
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      reject(new Error('图片原文件过大（超过 20MB），请先裁切后再试'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('无法读取图片文件'));
    reader.onload = () => {
      const srcUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('图片解析失败，请确认文件未损坏'));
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
            fileName: file.name || '剪贴板图片.png',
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
          reject(new Error('浏览器不支持画布压缩'));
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
          fileName: file.name || '剪贴板图片.jpg',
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
  hasExistingNodes = false,
  onApply,
}: AiSketchImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [prepared, setPrepared] = useState<PreparedImage | null>(null);
  const [hint, setHint] = useState('');
  const [recognizing, setRecognizing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<(NormalizedSketchResult & { model: string }) | null>(null);
  const [docTitleDraft, setDocTitleDraft] = useState('');
  const [insertMode, setInsertMode] = useState<'append' | 'replace'>('append');

  // Cleanup in-flight request on close/unmount
  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      setRecognizing(false);
      setApplying(false);
      setDragOver(false);
    }
  }, [open]);

  const handleSelectFile = useCallback(async (file: File | null | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setResult(null);
    try {
      const next = await compressImageFile(file);
      setPrepared(next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '图片处理失败');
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
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open, handleSelectFile]);

  const handleRecognize = async () => {
    if (!prepared || recognizing) return;
    setErrorMsg(null);
    setRecognizing(true);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const recognized = await api.sketchToFlowchart(
        {
          imageDataUrl: prepared.dataUrl,
          docId,
          shareToken,
          hint: hint.trim() || undefined,
          detailLevel: 'high',
        },
        controller.signal,
      );
      setResult(recognized);
      setDocTitleDraft(recognized.title || 'AI 还原流程图');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('识别失败，请稍后重试或换一张更清晰的草图');
      }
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
      await onApply({
        title: docTitleDraft.trim() || result.title || 'AI 还原流程图',
        nodes: result.nodes,
        edges: result.edges,
        insertMode: hasExistingNodes ? insertMode : 'append',
      });
      // Reset for next open
      setPrepared(null);
      setResult(null);
      setHint('');
      onOpenChange(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '写入画布失败，请稍后重试',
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
        <Dialog.Content
          className={`fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[94vw] ${
            result ? 'max-w-[780px]' : 'max-w-[500px]'
          } max-h-[90vh] overflow-y-auto bg-white border border-[#E5E7EB] rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.12)] p-5 z-50 transition-all`}
        >
          {/* Header */}
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                <ScanLine className="w-4 h-4" />
              </div>
              <Dialog.Title className="text-[15px] font-semibold text-[#111827]">
                {mode === 'workspace' ? 'AI 识图建图' : 'AI 识图还原为矢量流程图'}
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
            上传白板手绘草图或旧版静态流程图截图（支持直接 Ctrl/Cmd+V 粘贴），AI 自动识别图形、文字与连线关系并还原为可编辑矢量节点。
          </p>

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
              {!prepared ? (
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
                    点击选择图片、拖拽到此处，或直接粘贴截图
                  </p>
                  <p className="text-[12px] text-[#9CA3AF] mt-1">
                    支持 PNG / JPG / WebP，自动压缩优化并保持字迹清晰
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] overflow-hidden">
                  <div className="h-52 flex items-center justify-center p-3 bg-[#FAFAFA] relative">
                    <img
                      src={prepared.dataUrl}
                      alt="待识别草图预览"
                      className="max-h-full max-w-full object-contain rounded border border-[#E5E7EB] bg-white"
                    />
                    {recognizing && (
                      <div className="absolute inset-0 bg-white/80 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2.5">
                        <Loader2 className="w-6 h-6 text-[#2563EB] animate-spin" />
                        <div className="text-[13px] font-medium text-[#1F2937]">
                          正在识别图形、文字与连线拓扑…
                        </div>
                        <div className="text-[11.5px] text-[#6B7280]">
                          通常需要 5–15 秒，请稍候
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
                      更换图片
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[12px] font-medium text-[#4B5563] mb-1">
                  补充说明（可选）
                </label>
                <input
                  type="text"
                  maxLength={240}
                  disabled={recognizing}
                  value={hint}
                  onChange={(e) => setHint(e.target.value)}
                  placeholder="例如：虚线框是阶段分组 / 保留英文术语 / 重点识别菱形分支条件"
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
                    取消识别
                  </button>
                ) : (
                  <>
                    <Dialog.Close asChild>
                      <button
                        type="button"
                        className="h-9 px-3.5 rounded-lg border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] text-[13px]"
                      >
                        关闭
                      </button>
                    </Dialog.Close>
                    <button
                      type="button"
                      disabled={!prepared}
                      onClick={() => void handleRecognize()}
                      className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium flex items-center gap-1.5 disabled:opacity-40 transition"
                    >
                      <ScanLine className="w-4 h-4" />
                      开始智能识别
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
                    <span>原始草图 / 截图</span>
                    <button
                      type="button"
                      onClick={() => {
                        setResult(null);
                        setErrorMsg(null);
                      }}
                      className="text-[#2563EB] hover:underline"
                    >
                      返回调整
                    </button>
                  </div>
                  <div className="h-60 bg-[#FAFAFA] flex items-center justify-center p-2.5 overflow-hidden">
                    {prepared && (
                      <img
                        src={prepared.dataUrl}
                        alt="原图"
                        className="max-h-full max-w-full object-contain rounded"
                      />
                    )}
                  </div>
                </div>

                {/* Vector SVG Preview */}
                <div className="rounded-xl border border-[#BFDBFE] overflow-hidden flex flex-col">
                  <div className="px-3 py-1.5 bg-[#EFF6FF] border-b border-[#BFDBFE] text-[11.5px] font-medium text-[#1D4ED8] flex items-center justify-between">
                    <span>还原矢量预览</span>
                    <span>
                      {result.stats.nodeCount} 节点 · {result.stats.edgeCount} 连线
                      {result.stats.frameCount > 0
                        ? ` · ${result.stats.frameCount} 分组`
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
                      文档标题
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
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[12px] text-[#6B7280]">插入方式（支持 Ctrl/Cmd+Z 一键撤销）</span>
                    <div className="inline-flex rounded-md border border-[#E5E7EB] bg-white p-0.5 text-[12px]">
                      <button
                        type="button"
                        onClick={() => setInsertMode('append')}
                        className={`px-2.5 py-1 rounded transition ${
                          insertMode === 'append'
                            ? 'bg-[#1F2937] text-white font-medium'
                            : 'text-[#4B5563] hover:text-[#111827]'
                        }`}
                      >
                        追加到画布右侧
                      </button>
                      <button
                        type="button"
                        onClick={() => setInsertMode('replace')}
                        className={`px-2.5 py-1 rounded transition ${
                          insertMode === 'replace'
                            ? 'bg-[#1F2937] text-white font-medium'
                            : 'text-[#4B5563] hover:text-[#111827]'
                        }`}
                      >
                        替换当前画布
                      </button>
                    </div>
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
                  重新识别
                </button>
                <div className="flex items-center gap-2">
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      disabled={applying}
                      className="h-9 px-3.5 rounded-lg border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] text-[13px]"
                    >
                      取消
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
                      ? '创建可编辑流程图'
                      : insertMode === 'replace' && hasExistingNodes
                        ? '替换画布内容'
                        : '还原到画布'}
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
