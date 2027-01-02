import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { enabledDiagramTypes, type DiagramType } from '@looma/shared';
import { DiagramTypeIcon } from './DiagramTypeIcon';

const STORAGE_KEY = 'looma.last-diagram-type';
const DEFAULT_DIAGRAM_TYPE: DiagramType = 'whiteboard';

function pickerDiagramTypes() {
  const types = enabledDiagramTypes();
  return [...types].sort((a, b) => {
    if (a.id === DEFAULT_DIAGRAM_TYPE) return -1;
    if (b.id === DEFAULT_DIAGRAM_TYPE) return 1;
    return 0;
  });
}

export function readLastDiagramType(): DiagramType {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw && enabledDiagramTypes().some((item) => item.id === raw)) {
      return raw as DiagramType;
    }
  } catch {
    // Ignore storage failures and fall back to whiteboard.
  }
  return DEFAULT_DIAGRAM_TYPE;
}

export function rememberDiagramType(type: DiagramType): void {
  try {
    localStorage.setItem(STORAGE_KEY, type);
  } catch {
    // Ignore storage failures.
  }
}

interface CreateDiagramDialogProps {
  open: boolean;
  creating: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (diagramType: DiagramType) => void;
}

export function CreateDiagramDialog({
  open,
  creating,
  onOpenChange,
  onConfirm,
}: CreateDiagramDialogProps) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<DiagramType>(DEFAULT_DIAGRAM_TYPE);
  const types = pickerDiagramTypes();

  useEffect(() => {
    if (open) setSelected(readLastDiagramType());
  }, [open]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/20 z-50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(480px,calc(100vw-32px))] max-h-[min(720px,calc(100vh-32px))] -translate-x-1/2 -translate-y-1/2 bg-white border border-[#E5E7EB] rounded-xl shadow-[0_12px_32px_rgba(0,0,0,0.12)] p-5 flex flex-col">
          <Dialog.Title className="text-[16px] font-semibold text-[#111827]">
            {t('workspace.chooseTypeTitle')}
          </Dialog.Title>
          <Dialog.Description className="text-[13px] text-[#6B7280] mt-1">
            {t('workspace.chooseTypeHint')}
          </Dialog.Description>
          <div className="mt-4 flex flex-col gap-2 overflow-y-auto pr-0.5">
            {types.map((item) => {
              const active = selected === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelected(item.id)}
                  className={`text-left rounded-lg border px-3 py-2.5 transition flex items-center gap-3 ${
                    active
                      ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1F2937]'
                      : 'border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#4B5563]'
                  }`}
                >
                  <span
                    className={`w-12 h-9 rounded-md border flex items-center justify-center ${
                      active
                        ? 'border-[#BFDBFE] bg-white text-[#2563EB]'
                        : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#4B5563]'
                    }`}
                  >
                    <DiagramTypeIcon type={item.id} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-medium text-[#111827]">
                      {t(`diagramType.${item.id}`)}
                    </span>
                    <span className="block text-[12px] text-[#6B7280] mt-0.5 leading-relaxed">
                      {t(`diagramType.${item.id}Hint`)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-5 flex justify-end gap-2 shrink-0">
            <Dialog.Close asChild>
              <button
                type="button"
                className="h-9 px-3.5 rounded-lg border border-[#E5E7EB] bg-white text-[13px] text-[#374151]"
              >
                {t('common.cancel')}
              </button>
            </Dialog.Close>
            <button
              type="button"
              disabled={creating}
              onClick={() => {
                rememberDiagramType(selected);
                onConfirm(selected);
              }}
              className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium disabled:opacity-60"
            >
              {t('workspace.createSelected')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
