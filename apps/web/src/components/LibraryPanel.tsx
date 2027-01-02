import React, { useEffect, useState } from 'react';
import { publicLibraryItemsFor, type FlowEdgeModel, type FlowNodeModel, type LibraryItem } from '@looma/shared';
import { useTranslation } from 'react-i18next';
import type { YjsDocumentApi } from '../collab/useYjsDocument';
import { useEditorStore } from '../stores/useEditorStore';

const STORAGE_KEY = 'looma.personal-library';

function loadPersonal(): LibraryItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LibraryItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePersonal(items: LibraryItem[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

interface LibraryPanelProps {
  yjs: YjsDocumentApi;
  origin: { x: number; y: number };
}

export function LibraryPanel({ yjs, origin }: LibraryPanelProps) {
  const { t } = useTranslation();
  const activeTool = useEditorStore((s) => s.activeTool);
  const selectedNodeIds = useEditorStore((s) => s.selectedNodeIds);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const setSelection = useEditorStore((s) => s.setSelection);
  const showToast = useEditorStore((s) => s.showToast);
  const diagramType = useEditorStore((s) => s.diagramType);
  const publicItems = publicLibraryItemsFor(diagramType);
  const [personal, setPersonal] = useState<LibraryItem[]>([]);

  useEffect(() => {
    setPersonal(loadPersonal());
  }, [activeTool]);

  if (activeTool !== 'library') return null;

  const insert = (item: LibraryItem) => {
    const ids = yjs.insertLibraryItems(item.nodes, item.edges, origin.x, origin.y);
    if (ids.length) setSelection(ids, []);
    setActiveTool('select');
  };

  const saveSelection = () => {
    const nodes = yjs.nodes.filter((n) => selectedNodeIds.includes(n.id));
    if (nodes.length === 0) {
      showToast(t('library.needSelection'));
      return;
    }
    const idSet = new Set(nodes.map((n) => n.id));
    const minX = Math.min(...nodes.map((n) => n.x));
    const minY = Math.min(...nodes.map((n) => n.y));
    const item: LibraryItem = {
      id: `lib_${Date.now()}`,
      name: nodes[0]?.text || t('library.untitled'),
      nodes: nodes.map((n) => ({ ...n, x: n.x - minX, y: n.y - minY })),
      edges: yjs.edges.filter((e: FlowEdgeModel) => idSet.has(e.source) && idSet.has(e.target)),
    };
    const next = [item, ...personal].slice(0, 40);
    savePersonal(next);
    setPersonal(next);
    showToast(t('library.saved'));
  };

  const renderList = (items: LibraryItem[], empty: string) =>
    items.length === 0 ? (
      <p className="text-[12px] text-[#9CA3AF] px-1 py-2">{empty}</p>
    ) : (
      <div className="space-y-1">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => insert(item)}
            className="w-full text-left px-2.5 py-2 rounded-md border border-[#E5E7EB] hover:border-[#2563EB] hover:bg-[#EFF6FF] text-[12.5px] text-[#1F2937]"
          >
            {t(`library.${item.id}`, { defaultValue: item.name })}
            <span className="block text-[11px] text-[#9CA3AF]">
              {item.nodes.length} · {item.edges.length}
            </span>
          </button>
        ))}
      </div>
    );

  return (
    <aside className="absolute left-[62px] top-1/2 -translate-y-1/2 z-40 w-[220px] max-h-[70vh] overflow-y-auto bg-white border border-[#E5E7EB] rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.08)] p-3">
      <div className="flex items-center justify-between mb-2">
        <div className="text-[13px] font-semibold text-[#1F2937]">{t('library.title')}</div>
        <button
          type="button"
          onClick={() => setActiveTool('select')}
          className="text-[12px] text-[#6B7280] hover:text-[#1F2937]"
        >
          {t('common.close')}
        </button>
      </div>
      <button
        type="button"
        onClick={saveSelection}
        className="w-full h-8 mb-3 rounded-md border border-[#E5E7EB] text-[12px] text-[#374151] hover:bg-[#F9FAFB]"
      >
        {t('library.saveSelection')}
      </button>
      <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">{t('library.public')}</div>
      {renderList(publicItems, t('library.empty'))}
      <div className="text-[11.5px] font-medium text-[#6B7280] mt-3 mb-1.5">{t('library.personal')}</div>
      {renderList(personal, t('library.emptyPersonal'))}
    </aside>
  );
}
