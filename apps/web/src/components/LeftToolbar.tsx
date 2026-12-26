import React from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import {
  Hand,
  MessageSquarePlus,
  MousePointer2,
  MoveUpRight,
  Type,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { hasMinRole, type FlowNodeType } from '@looma/shared';
import { useEditorStore, type ActiveTool } from '../stores/useEditorStore';

function ShapeIcon({ type }: { type: FlowNodeType }) {
  switch (type) {
    case 'startEnd':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect
            x="2"
            y="5"
            width="14"
            height="8"
            rx="4"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      );
    case 'process':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect
            x="2.5"
            y="4.5"
            width="13"
            height="9"
            rx="2"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      );
    case 'decision':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <polygon
            points="9,2.5 15.5,9 9,15.5 2.5,9"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'io':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <polygon
            points="4.5,4.5 15.5,4.5 13.5,13.5 2.5,13.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'subprocess':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect
            x="2"
            y="4.5"
            width="14"
            height="9"
            rx="1.8"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <line x1="5" y1="4.5" x2="5" y2="13.5" stroke="currentColor" strokeWidth="1.3" />
          <line x1="13" y1="4.5" x2="13" y2="13.5" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      );
    case 'text':
      return <Type className="w-[17px] h-[17px]" />;
    case 'frame':
      return (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect
            x="2.5"
            y="3"
            width="13"
            height="12"
            rx="2"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeDasharray="3 2"
          />
        </svg>
      );
  }
}

const SHAPE_TOOLS: Array<{
  id: FlowNodeType;
  shortcut?: string;
}> = [
  { id: 'startEnd', shortcut: 'O' },
  { id: 'process', shortcut: 'R' },
  { id: 'decision', shortcut: 'D' },
  { id: 'io' },
  { id: 'subprocess' },
  { id: 'text', shortcut: 'T' },
  { id: 'frame', shortcut: 'F' },
];

export function LeftToolbar() {
  const { t } = useTranslation();
  const myRole = useEditorStore((s) => s.myRole);
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);

  const canEdit = hasMinRole(myRole, 'editor');
  const canComment = hasMinRole(myRole, 'commenter');

  const modeTools: Array<{
    id: ActiveTool;
    label: string;
    shortcut: string;
    icon: React.ReactNode;
    enabled: boolean;
  }> = [
    {
      id: 'select',
      label: t('toolbar.select'),
      shortcut: 'V',
      icon: <MousePointer2 className="w-[17px] h-[17px]" />,
      enabled: true,
    },
    {
      id: 'pan',
      label: t('toolbar.pan'),
      shortcut: 'H',
      icon: <Hand className="w-[17px] h-[17px]" />,
      enabled: true,
    },
    {
      id: 'connector',
      label: t('toolbar.connector'),
      shortcut: 'L',
      icon: <MoveUpRight className="w-[17px] h-[17px]" />,
      enabled: canEdit,
    },
    {
      id: 'comment',
      label: t('toolbar.comment'),
      shortcut: 'C',
      icon: <MessageSquarePlus className="w-[17px] h-[17px]" />,
      enabled: canComment,
    },
  ];

  return (
    <Tooltip.Provider delayDuration={250}>
      <aside className="absolute left-4 top-1/2 -translate-y-1/2 z-20 w-[46px] bg-white border border-[#E5E7EB] rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.05)] py-1.5 flex flex-col items-center gap-1">
        {modeTools.map((tool) => {
          const active = activeTool === tool.id;
          return (
            <Tooltip.Root key={tool.id}>
              <Tooltip.Trigger asChild>
                <button
                  type="button"
                  disabled={!tool.enabled}
                  onClick={() => setActiveTool(tool.id)}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
                    active
                      ? 'bg-[#EFF6FF] text-[#2563EB]'
                      : tool.enabled
                        ? 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                        : 'text-[#D1D5DB] cursor-not-allowed'
                  }`}
                >
                  {tool.icon}
                </button>
              </Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Content
                  side="right"
                  sideOffset={10}
                  className="bg-[#1F2937] text-white text-[11.5px] px-2 py-1 rounded shadow-sm z-50"
                >
                  {tool.label}{' '}
                  <span className="text-[#9CA3AF] ml-1">{tool.shortcut}</span>
                </Tooltip.Content>
              </Tooltip.Portal>
            </Tooltip.Root>
          );
        })}

        {canEdit && (
          <>
            <div className="w-6 h-px bg-[#E5E7EB] my-1" />

            {SHAPE_TOOLS.map((shape) => {
              const active = activeTool === shape.id;
              return (
                <Tooltip.Root key={shape.id}>
                  <Tooltip.Trigger asChild>
                    <button
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          'application/x-looma-node-type',
                          shape.id,
                        );
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() =>
                        setActiveTool(active ? 'select' : shape.id)
                      }
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition cursor-grab active:cursor-grabbing ${
                        active
                          ? 'bg-[#EFF6FF] text-[#2563EB]'
                          : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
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
                      {shape.shortcut && (
                        <span className="text-[#9CA3AF] ml-1">
                          {shape.shortcut}
                        </span>
                      )}
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              );
            })}
          </>
        )}
      </aside>
    </Tooltip.Provider>
  );
}
