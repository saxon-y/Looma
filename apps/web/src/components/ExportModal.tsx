import React, { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Copy, Download, Upload, X } from 'lucide-react';
import {
  hasMinRole,
  type DiagramType,
  type EffectiveRole,
  type FlowEdgeModel,
  type FlowNodeModel,
} from '@looma/shared';
import { useTranslation } from 'react-i18next';
import { translateCaughtError } from '../i18n/errors';
import {
  copyDiagramToClipboard,
  exportDiagramAsJson,
  exportDiagramAsPdf,
  exportDiagramAsPng,
  exportDiagramAsPptx,
  exportDiagramAsSvg,
  parseImportedDiagramJson,
} from '../export/exporter';
import { useEditorStore } from '../stores/useEditorStore';

interface ExportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  myRole: EffectiveRole;
  nodes: FlowNodeModel[];
  edges: FlowEdgeModel[];
  selectedNodeIds: string[];
  diagramType: DiagramType;
  onImport: (nodes: FlowNodeModel[], edges: FlowEdgeModel[]) => void;
}

export function ExportModal({
  open,
  onOpenChange,
  title,
  myRole,
  nodes,
  edges,
  selectedNodeIds,
  diagramType,
  onImport,
}: ExportModalProps) {
  const { t } = useTranslation();
  const showToast = useEditorStore((s) => s.showToast);
  const [format, setFormat] = useState<'png' | 'svg' | 'json' | 'pdf' | 'pptx'>('png');
  const [scale, setScale] = useState<1 | 2>(2);
  const [background, setBackground] = useState<'white' | 'transparent'>('white');
  const [scope, setScope] = useState<'all' | 'selection'>('all');
  const [exporting, setExporting] = useState(false);
  const [importErr, setImportErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const canEdit = hasMinRole(myRole, 'editor');
  const hasSelection = selectedNodeIds.length > 0;

  const handleExport = async () => {
    setExporting(true);
    try {
      const effectiveScope: 'all' | 'selection' =
        scope === 'selection' && hasSelection ? 'selection' : 'all';
      if (format === 'json') {
        const filteredNodes =
          effectiveScope === 'selection'
            ? nodes.filter((n) => selectedNodeIds.includes(n.id))
            : nodes;
        const nSet = new Set(filteredNodes.map((n) => n.id));
        const filteredEdges = edges.filter(
          (e) => nSet.has(e.source) && nSet.has(e.target),
        );
        exportDiagramAsJson(title, filteredNodes, filteredEdges, diagramType);
      } else if (format === 'svg') {
        exportDiagramAsSvg(title, nodes, edges, {
          scope: effectiveScope,
          selectedNodeIds:
            effectiveScope === 'selection' ? selectedNodeIds : undefined,
          background,
          padding: 36,
        });
      } else if (format === 'pdf') {
        await exportDiagramAsPdf(title, nodes, edges, {
          scope: effectiveScope,
          selectedNodeIds:
            effectiveScope === 'selection' ? selectedNodeIds : undefined,
          background: 'white',
          scale,
          padding: 36,
        });
      } else if (format === 'pptx') {
        await exportDiagramAsPptx(title, nodes, edges, {
          scope: effectiveScope,
          selectedNodeIds:
            effectiveScope === 'selection' ? selectedNodeIds : undefined,
          background: 'white',
          scale,
          padding: 36,
        });
      } else {
        await exportDiagramAsPng(title, nodes, edges, {
          scope: effectiveScope,
          selectedNodeIds:
            effectiveScope === 'selection' ? selectedNodeIds : undefined,
          background,
          scale,
          padding: 36,
        });
      }
      showToast(t('export.exported', { format: format.toUpperCase() }));
      onOpenChange(false);
    } catch (err) {
      showToast(translateCaughtError(err, 'export.failed'));
    } finally {
      setExporting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportErr(null);
    try {
      const raw = await file.text();
      const parsed = parseImportedDiagramJson(raw);
      if ((parsed.diagramType ?? 'flowchart') !== diagramType) {
        throw new Error(t('errors.DIAGRAM_TYPE_MISMATCH'));
      }
      onImport(parsed.nodes, parsed.edges);
      showToast(
        t('export.imported', {
          nodes: parsed.nodes.length,
          edges: parsed.edges.length,
        }),
      );
      onOpenChange(false);
    } catch (err) {
      setImportErr(translateCaughtError(err, 'export.parseFailed'));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/25 backdrop-blur-[1px] z-50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[92vw] max-w-[420px] bg-white border border-[#E5E7EB] rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.12)] p-5 z-50">
          <div className="flex items-center justify-between mb-4">
            <Dialog.Title className="text-[15px] font-semibold text-[#111827]">
              {t('export.title')}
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

          <div className="space-y-4 text-[12.5px]">
            <div>
              <div className="text-[12px] font-medium text-[#4B5563] mb-1.5">
                {t('export.format')}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'png', label: t('export.png'), sub: t('export.pngHint') },
                    { id: 'svg', label: t('export.svg'), sub: t('export.svgHint') },
                    { id: 'json', label: t('export.json'), sub: t('export.jsonHint') },
                    { id: 'pdf', label: t('export.pdf'), sub: t('export.pdfHint') },
                    { id: 'pptx', label: t('export.pptx'), sub: t('export.pptxHint') },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFormat(item.id)}
                    className={`p-2.5 rounded-lg border text-left transition ${
                      format === item.id
                        ? 'border-[#2563EB] bg-[#EFF6FF]'
                        : 'border-[#E5E7EB] hover:bg-[#F9FAFB]'
                    }`}
                  >
                    <div className="font-medium text-[#1F2937]">{item.label}</div>
                    <div className="text-[11px] text-[#6B7280] mt-0.5">
                      {item.sub}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {(format === 'png' || format === 'pdf' || format === 'pptx') && (
              <div>
                <div className="text-[12px] font-medium text-[#4B5563] mb-1.5">
                  {t('export.scale')}
                </div>
                <div className="flex gap-2">
                  {([1, 2] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setScale(s)}
                      className={`flex-1 h-8 rounded-md border ${
                        scale === s
                          ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] font-medium'
                          : 'border-[#E5E7EB] text-[#4B5563]'
                      }`}
                    >
                      {s}x {s === 2 ? t('export.scaleHd') : t('export.scaleStd')}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {format !== 'json' && format !== 'pdf' && format !== 'pptx' && (
              <div>
                <div className="text-[12px] font-medium text-[#4B5563] mb-1.5">
                  {t('export.background')}
                </div>
                <div className="flex gap-2">
                  {(
                    [
                      { id: 'white', label: t('export.white') },
                      { id: 'transparent', label: t('export.transparent') },
                    ] as const
                  ).map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setBackground(bg.id)}
                      className={`flex-1 h-8 rounded-md border ${
                        background === bg.id
                          ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] font-medium'
                          : 'border-[#E5E7EB] text-[#4B5563]'
                      }`}
                    >
                      {bg.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="text-[12px] font-medium text-[#4B5563] mb-1.5">
                {t('export.scope')}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`flex-1 h-8 rounded-md border ${
                    scope === 'all'
                      ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] font-medium'
                      : 'border-[#E5E7EB] text-[#4B5563]'
                  }`}
                >
                  {t('export.all', { count: nodes.length })}
                </button>
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => setScope('selection')}
                  className={`flex-1 h-8 rounded-md border disabled:opacity-40 ${
                    scope === 'selection' && hasSelection
                      ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] font-medium'
                      : 'border-[#E5E7EB] text-[#4B5563]'
                  }`}
                >
                  {t('export.selection', { count: selectedNodeIds.length })}
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={exporting || nodes.length === 0}
              onClick={() => void handleExport()}
              className="w-full h-9 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium flex items-center justify-center gap-1.5 disabled:opacity-40 transition"
            >
              <Download className="w-4 h-4" />
              {exporting ? t('export.generating') : t('export.download', { format: format.toUpperCase() })}
            </button>

            {(format === 'png' || format === 'svg') && (
              <button
                type="button"
                disabled={exporting || nodes.length === 0}
                onClick={() => {
                  const effectiveScope: 'all' | 'selection' =
                    scope === 'selection' && hasSelection ? 'selection' : 'all';
                  void copyDiagramToClipboard(
                    nodes,
                    edges,
                    {
                      scope: effectiveScope,
                      selectedNodeIds:
                        effectiveScope === 'selection' ? selectedNodeIds : undefined,
                      background,
                      scale,
                      padding: 36,
                    },
                    format,
                  )
                    .then(() => showToast(t('export.copied')))
                    .catch(() => showToast(t('export.copyFailed')));
                }}
                className="w-full h-8 rounded-md border border-[#E5E7EB] text-[#374151] hover:bg-[#F9FAFB] flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <Copy className="w-3.5 h-3.5" />
                {t('export.copyClipboard')}
              </button>
            )}

            {canEdit && (
              <div className="pt-3 border-t border-[#F3F4F6]">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,.looma.json,application/json"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full h-8 rounded-md border border-dashed border-[#CBD5E1] hover:border-[#2563EB] text-[#4B5563] hover:text-[#2563EB] flex items-center justify-center gap-1.5 transition"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {t('export.import')}
                </button>
                {importErr && (
                  <p className="mt-1.5 text-[11.5px] text-[#DC2626]">
                    {importErr}
                  </p>
                )}
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
