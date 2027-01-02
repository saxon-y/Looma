import React from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as Tooltip from '@radix-ui/react-tooltip';
import { MoreHorizontal, MousePointer2, MoveUpRight, Type } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  getCanvasToolSpec,
  getDiagramTypeSpec,
  hasMinRole,
  isPlaceableTool,
  type CanvasToolId,
} from '@looma/shared';
import { useEditorStore, type ActiveTool } from '../stores/useEditorStore';

function ShapeIcon({ type }: { type: string }) {
  switch (type) {
    case 'startEnd':
    case 'bpmnStart':
    case 'bpmnEnd':
    case 'bpmnEvent':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect x="2" y="5" width="14" height="8" rx="4" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'process':
    case 'rect':
    case 'bpmnTask':
    case 'erEntity':
    case 'orgPerson':
    case 'umlClass':
    case 'ganttTask':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect x="2.5" y="4.5" width="13" height="9" rx="2" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'decision':
    case 'erRelation':
    case 'bpmnGateway':
    case 'bpmnParallel':
    case 'ganttMilestone':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <polygon points="9,2.5 15.5,9 9,15.5 2.5,9" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case 'ellipse':
    case 'umlUseCase':
    case 'erAttribute':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <ellipse cx="9" cy="9" rx="6.5" ry="4.5" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'text':
      return <Type className="w-[17px] h-[17px]" />;
    case 'frame':
    case 'pool':
    case 'lane':
    case 'umlPackage':
    case 'ganttAxis':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect x="2.5" y="3" width="13" height="12" rx="2" stroke="currentColor" strokeWidth="1.4" strokeDasharray="3 2" />
        </svg>
      );
    case 'sticky':
    case 'umlNote':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect x="3.5" y="3.5" width="11" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'topic':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect x="3" y="6" width="12" height="6" rx="3" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'umlActor':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <circle cx="9" cy="5" r="2.2" stroke="currentColor" strokeWidth="1.4" />
          <path d="M9 7.4v4.2M6 9.4h6M7 14.2 9 11.6l2 2.6" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    default:
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect x="3" y="4" width="12" height="10" rx="2" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
  }
}

export function LeftToolbar() {
  const { t } = useTranslation();
  const myRole = useEditorStore((s) => s.myRole);
  const diagramType = useEditorStore((s) => s.diagramType);
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const spec = getDiagramTypeSpec(diagramType);

  const canEdit = hasMinRole(myRole, 'editor');
  const canComment = hasMinRole(myRole, 'commenter');

  const toolEnabled = (id: CanvasToolId) => {
    const tool = getCanvasToolSpec(id);
    if (!tool) return false;
    if (tool.needsEdit && !canEdit) return false;
    if (tool.needsComment && !canComment) return false;
    return spec.allowedTools.includes(id) || id === 'select' || id === 'comment';
  };

  const primaryTools = spec.primaryTools.filter((id) => toolEnabled(id));
  const moreItems = spec.moreTools.filter((item) => toolEnabled(item.id));
  const moreActive = moreItems.some((item) => item.id === activeTool);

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

  const shortcutFor = (id: CanvasToolId) => {
    const found = Object.entries(spec.shortcuts).find(([, tool]) => tool === id);
    return found ? found[0].replace('shift+', 'Shift+').toUpperCase().replace('SHIFT+', 'Shift+') : '';
  };

  const moreGroups: Array<'select' | 'draw' | 'shape' | 'insert' | 'collab'> = [
    'select',
    'draw',
    'shape',
    'insert',
    'collab',
  ];

  return (
    <Tooltip.Provider delayDuration={250}>
      <aside className="absolute left-4 top-1/2 -translate-y-1/2 z-40 w-[46px] bg-white border border-[#E5E7EB] rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.05)] py-1.5 flex flex-col items-center gap-1">
        {renderBtn('select', t('toolbar.select'), 'V', <MousePointer2 className="w-[17px] h-[17px]" />)}

        {primaryTools.length > 0 && (
          <>
            <div className="w-6 h-px bg-[#E5E7EB] my-1" />
            {primaryTools.map((toolId) => {
              if (toolId === 'connector') {
                return renderBtn(
                  'connector',
                  t('toolbar.connector'),
                  shortcutFor('connector'),
                  <MoveUpRight className="w-[17px] h-[17px]" />,
                );
              }
              if (toolId === 'freedraw' || toolId === 'image') {
                return renderBtn(
                  toolId,
                  t(`toolbar.${toolId}`),
                  shortcutFor(toolId),
                  <ShapeIcon type={toolId} />,
                );
              }
              const active = activeTool === toolId;
              const placeable = isPlaceableTool(toolId);
              return (
                <Tooltip.Root key={toolId}>
                  <Tooltip.Trigger asChild>
                    <button
                      type="button"
                      draggable={placeable}
                      aria-label={t('toolbar.shapeHint', { label: t(`toolbar.${toolId}`) })}
                      onDragStart={(e) => {
                        if (!placeable) return;
                        e.dataTransfer.setData('application/x-looma-node-type', toolId);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => setActiveTool(active ? 'select' : (toolId as ActiveTool))}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
                        placeable ? 'cursor-grab active:cursor-grabbing' : ''
                      } ${
                        active ? 'bg-[#EFF6FF] text-[#2563EB]' : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                      }`}
                    >
                      <ShapeIcon type={toolId} />
                    </button>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content
                      side="right"
                      sideOffset={10}
                      className="bg-[#1F2937] text-white text-[11.5px] px-2 py-1 rounded shadow-sm z-50"
                    >
                      {t('toolbar.shapeHint', { label: t(`toolbar.${toolId}`) })}
                      {shortcutFor(toolId) && (
                        <span className="text-[#9CA3AF] ml-1">{shortcutFor(toolId)}</span>
                      )}
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              );
            })}
          </>
        )}

        {moreItems.length > 0 && (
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
                    const items = moreItems.filter((item) => item.group === group);
                    if (items.length === 0) return null;
                    const showDivider =
                      groupIndex > 0 &&
                      moreGroups
                        .slice(0, groupIndex)
                        .some((prev) => moreItems.some((item) => item.group === prev));
                    return (
                      <React.Fragment key={group}>
                        {showDivider && <DropdownMenu.Separator className="my-1 h-px bg-[#F3F4F6]" />}
                        {items.map((item) => {
                          const active = activeTool === item.id;
                          return (
                            <DropdownMenu.Item
                              key={item.id}
                              onSelect={() => setActiveTool(item.id as ActiveTool)}
                              className={`px-3 py-1.5 cursor-pointer outline-none flex items-center justify-between gap-6 ${
                                active ? 'bg-[#EFF6FF] text-[#2563EB]' : 'hover:bg-[#F3F4F6]'
                              }`}
                            >
                              <span>{t(`toolbar.${item.id}`)}</span>
                              {shortcutFor(item.id) && (
                                <span className={`text-[11px] ${active ? 'text-[#93C5FD]' : 'text-[#9CA3AF]'}`}>
                                  {shortcutFor(item.id)}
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
