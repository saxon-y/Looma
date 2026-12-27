import React from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as Tooltip from '@radix-ui/react-tooltip';
import { MoreHorizontal, MousePointer2, MoveUpRight, Type } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { hasMinRole, type FlowNodeType } from '@looma/shared';
import { useEditorStore, type ActiveTool } from '../stores/useEditorStore';

function ShapeIcon({ type }: { type: FlowNodeType }) {
  switch (type) {
    case 'startEnd':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect x="2" y="5" width="14" height="8" rx="4" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'process':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect x="2.5" y="4.5" width="13" height="9" rx="2" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'decision':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <polygon points="9,2.5 15.5,9 9,15.5 2.5,9" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case 'text':
      return <Type className="w-[17px] h-[17px]" />;
    case 'frame':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect x="2.5" y="3" width="13" height="12" rx="2" stroke="currentColor" strokeWidth="1.4" strokeDasharray="3 2" />
        </svg>
      );
    default:
      return null;
  }
}

const PRIMARY_SHAPES: Array<{ id: FlowNodeType; shortcut?: string }> = [
  { id: 'startEnd', shortcut: 'O' },
  { id: 'process', shortcut: 'R' },
  { id: 'decision', shortcut: 'D' },
  { id: 'text', shortcut: 'T' },
  { id: 'frame', shortcut: 'F' },
];

type MoreItem = {
  id: ActiveTool;
  shortcut: string;
  enabled: boolean;
  group: 'select' | 'draw' | 'shape' | 'insert' | 'collab';
};

export function LeftToolbar() {
  const { t } = useTranslation();
  const myRole = useEditorStore((s) => s.myRole);
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);

  const canEdit = hasMinRole(myRole, 'editor');

  const moreItems: MoreItem[] = [
    { id: 'lasso', shortcut: 'Shift+V', enabled: canEdit, group: 'select' },
    { id: 'pan', shortcut: 'H', enabled: true, group: 'select' },
    { id: 'line', shortcut: 'Shift+L', enabled: canEdit, group: 'draw' },
    { id: 'freedraw', shortcut: 'P', enabled: canEdit, group: 'draw' },
    { id: 'eraser', shortcut: 'E', enabled: canEdit, group: 'draw' },
    { id: 'bucket', shortcut: 'B', enabled: canEdit, group: 'draw' },
    { id: 'ellipse', shortcut: 'Shift+O', enabled: canEdit, group: 'shape' },
    { id: 'io', shortcut: '', enabled: canEdit, group: 'shape' },
    { id: 'subprocess', shortcut: '', enabled: canEdit, group: 'shape' },
    { id: 'sticky', shortcut: 'N', enabled: canEdit, group: 'shape' },
    { id: 'image', shortcut: 'I', enabled: canEdit, group: 'insert' },
    { id: 'embed', shortcut: '', enabled: canEdit, group: 'insert' },
    { id: 'library', shortcut: '', enabled: canEdit, group: 'insert' },
    { id: 'laser', shortcut: 'K', enabled: true, group: 'collab' },
  ];

  const visibleMoreItems = moreItems.filter((item) => item.enabled);
  const moreActive = visibleMoreItems.some((item) => item.id === activeTool);

  const renderBtn = (
    id: ActiveTool,
    label: string,
    shortcut: string,
    icon: React.ReactNode,
    enabled = true,
  ) => {
    const active = activeTool === id;
    return (
      <Tooltip.Root key={id}>
        <Tooltip.Trigger asChild>
          <button
            type="button"
            disabled={!enabled}
            aria-label={shortcut ? `${label} ${shortcut}` : label}
            onClick={() => setActiveTool(id)}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
              active
                ? 'bg-[#EFF6FF] text-[#2563EB]'
                : enabled
                  ? 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                  : 'text-[#D1D5DB] cursor-not-allowed'
            }`}
          >
            {icon}
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="right"
            sideOffset={10}
            className="bg-[#1F2937] text-white text-[11.5px] px-2 py-1 rounded shadow-sm z-50"
          >
            {label} {shortcut && <span className="text-[#9CA3AF] ml-1">{shortcut}</span>}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    );
  };

  const moreGroups: Array<MoreItem['group']> = ['select', 'draw', 'shape', 'insert', 'collab'];

  return (
    <Tooltip.Provider delayDuration={250}>
      <aside className="absolute left-4 top-1/2 -translate-y-1/2 z-40 w-[46px] bg-white border border-[#E5E7EB] rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.05)] py-1.5 flex flex-col items-center gap-1">
        {renderBtn('select', t('toolbar.select'), 'V', <MousePointer2 className="w-[17px] h-[17px]" />)}
        {canEdit &&
          renderBtn('connector', t('toolbar.connector'), 'L', <MoveUpRight className="w-[17px] h-[17px]" />)}

        {canEdit && (
          <>
            <div className="w-6 h-px bg-[#E5E7EB] my-1" />
            {PRIMARY_SHAPES.map((shape) => {
              const active = activeTool === shape.id;
              return (
                <Tooltip.Root key={shape.id}>
                  <Tooltip.Trigger asChild>
                    <button
                      type="button"
                      draggable
                      aria-label={t('toolbar.shapeHint', { label: t(`toolbar.${shape.id}`) })}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-looma-node-type', shape.id);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => setActiveTool(active ? 'select' : shape.id)}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition cursor-grab active:cursor-grabbing ${
                        active ? 'bg-[#EFF6FF] text-[#2563EB]' : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                      }`}
                    >
                      <ShapeIcon type={shape.id} />
                    </button>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content
                      side="right"
                      sideOffset={10}
                      className="bg-[#1F2937] text-white text-[11.5px] px-2 py-1 rounded shadow-sm z-50"
                    >
                      {t('toolbar.shapeHint', { label: t(`toolbar.${shape.id}`) })}
                      {shape.shortcut && <span className="text-[#9CA3AF] ml-1">{shape.shortcut}</span>}
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              );
            })}
          </>
        )}

        {visibleMoreItems.length > 0 && (
          <>
            <div className="w-6 h-px bg-[#E5E7EB] my-1" />
            <DropdownMenu.Root>
              <Tooltip.Root>
                <Tooltip.Trigger asChild>
                  <DropdownMenu.Trigger asChild>
                    <button
                      type="button"
                      aria-label={t('toolbar.more')}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
                        moreActive
                          ? 'bg-[#EFF6FF] text-[#2563EB]'
                          : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                      }`}
                    >
                      <MoreHorizontal className="w-[17px] h-[17px]" />
                    </button>
                  </DropdownMenu.Trigger>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content
                    side="right"
                    sideOffset={10}
                    className="bg-[#1F2937] text-white text-[11.5px] px-2 py-1 rounded shadow-sm z-50"
                  >
                    {t('toolbar.more')}
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  side="right"
                  align="end"
                  sideOffset={10}
                  className="min-w-[188px] bg-white border border-[#E5E7EB] rounded-lg shadow-[0_6px_20px_rgba(0,0,0,0.08)] py-1 text-[12.5px] text-[#1F2937] z-50"
                >
                  {moreGroups.map((group, groupIndex) => {
                    const items = visibleMoreItems.filter((item) => item.group === group);
                    if (items.length === 0) return null;
                    const showDivider =
                      groupIndex > 0 &&
                      moreGroups
                        .slice(0, groupIndex)
                        .some((prev) => visibleMoreItems.some((item) => item.group === prev));
                    return (
                      <React.Fragment key={group}>
                        {showDivider && <DropdownMenu.Separator className="my-1 h-px bg-[#F3F4F6]" />}
                        {items.map((item) => {
                          const active = activeTool === item.id;
                          return (
                            <DropdownMenu.Item
                              key={item.id}
                              onSelect={() => setActiveTool(item.id)}
                              className={`px-3 py-1.5 cursor-pointer outline-none flex items-center justify-between gap-6 ${
                                active ? 'bg-[#EFF6FF] text-[#2563EB]' : 'hover:bg-[#F3F4F6]'
                              }`}
                            >
                              <span>{t(`toolbar.${item.id}`)}</span>
                              {item.shortcut && (
                                <span className={`text-[11px] ${active ? 'text-[#93C5FD]' : 'text-[#9CA3AF]'}`}>
                                  {item.shortcut}
                                </span>
                              )}
                            </DropdownMenu.Item>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </>
        )}
      </aside>
    </Tooltip.Provider>
  );
}
