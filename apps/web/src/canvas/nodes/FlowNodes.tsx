import React, { memo, useEffect, useRef } from 'react';
import {
  Handle,
  NodeResizer,
  Position,
  type NodeProps,
} from '@xyflow/react';
import { Plus } from 'lucide-react';
import {
  hasMinRole,
  type FlowNodeModel,
  type HandlePosition,
} from '@looma/shared';
import { useTranslation } from 'react-i18next';
import { useEditorStore } from '../../stores/useEditorStore';

export interface CustomFlowNodeData extends Record<string, unknown> {
  model: FlowNodeModel;
  onTextChange: (nodeId: string, text: string) => void;
  onResizeEnd: (
    nodeId: string,
    width: number,
    height: number,
    x: number,
    y: number,
  ) => void;
  onQuickExtend: (nodeId: string, dir: HandlePosition) => void;
  onAddComment: (nodeId: string) => void;
}

const HANDLE_SPECS: Array<{ id: HandlePosition; pos: Position }> = [
  { id: 'top', pos: Position.Top },
  { id: 'right', pos: Position.Right },
  { id: 'bottom', pos: Position.Bottom },
  { id: 'left', pos: Position.Left },
];

const QUICK_EXTEND_POS: Record<HandlePosition, string> = {
  top: 'left-1/2 -top-7 -translate-x-1/2',
  right: '-right-7 top-1/2 -translate-y-1/2',
  bottom: 'left-1/2 -bottom-7 -translate-x-1/2',
  left: '-left-7 top-1/2 -translate-y-1/2',
};

function BaseFlowNodeInner({ id, data, selected }: NodeProps) {
  const { t } = useTranslation();
  const { model, onTextChange, onResizeEnd, onQuickExtend } =
    data as CustomFlowNodeData;

  const myRole = useEditorStore((s) => s.myRole);
  const editingNodeId = useEditorStore((s) => s.editingNodeId);
  const setEditingNodeId = useEditorStore((s) => s.setEditingNodeId);
  const selectedCount = useEditorStore((s) => s.selectedNodeIds.length);
  const activeTool = useEditorStore((s) => s.activeTool);
  const remotePeer = useEditorStore((s) =>
    s.peers.find((p) => p.selectedNodeIds.includes(id)),
  );

  const canEdit = hasMinRole(myRole, 'editor');
  const isEditing = editingNodeId === id && canEdit;
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
    }
  }, [isEditing]);

  // Auto-expand height when multiline text overflows standard rectangular shapes
  useEffect(() => {
    if (!isEditing || !textareaRef.current) return;
    if (
      model.type === 'decision' ||
      model.type === 'frame' ||
      model.type === 'startEnd'
    ) {
      return;
    }
    const scrollH = textareaRef.current.scrollHeight + 18;
    if (scrollH > model.height + 2) {
      onResizeEnd(id, model.width, scrollH, model.x, model.y);
    }
  }, [model.text, isEditing, id, model.height, model.width, model.x, model.y, model.type, onResizeEnd]);

  const { style, width, height, type } = model;
  const strokeDash = style.lineStyle === 'dashed' ? '6 4' : undefined;
  const isFrame = type === 'frame';
  const showQuickExtend =
    selected &&
    selectedCount === 1 &&
    canEdit &&
    !isEditing &&
    !isFrame &&
    type !== 'text' &&
    activeTool === 'select';

  const alignClass =
    style.textAlign === 'left'
      ? 'text-left justify-start'
      : style.textAlign === 'right'
        ? 'text-right justify-end'
        : 'text-center justify-center';

  const renderShapeBackground = () => {
    if (isFrame) {
      return (
        <div
          className="w-full h-full rounded-[10px] transition-colors"
          style={{
            background: style.fill,
            border: `${style.strokeWidth}px dashed ${selected ? '#2563EB' : style.stroke}`,
          }}
        />
      );
    }

    if (type === 'startEnd') {
      return (
        <div
          className="w-full h-full rounded-full"
          style={{
            background: style.fill,
            border: `${style.strokeWidth}px ${style.lineStyle} ${style.stroke}`,
          }}
        />
      );
    }

    if (type === 'process') {
      return (
        <div
          className="w-full h-full rounded-[7px]"
          style={{
            background: style.fill,
            border: `${style.strokeWidth}px ${style.lineStyle} ${style.stroke}`,
          }}
        />
      );
    }

    if (type === 'subprocess') {
      return (
        <div
          className="w-full h-full rounded-[7px] relative"
          style={{
            background: style.fill,
            border: `${style.strokeWidth}px ${style.lineStyle} ${style.stroke}`,
          }}
        >
          <div
            className="absolute top-0 bottom-0 left-[11px]"
            style={{ width: style.strokeWidth, background: style.stroke }}
          />
          <div
            className="absolute top-0 bottom-0 right-[11px]"
            style={{ width: style.strokeWidth, background: style.stroke }}
          />
        </div>
      );
    }

    if (type === 'decision') {
      return (
        <svg
          className="w-full h-full overflow-visible block"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <polygon
            points="50,1 99,50 50,99 1,50"
            fill={style.fill}
            stroke={style.stroke}
            strokeWidth={style.strokeWidth}
            strokeDasharray={strokeDash}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      );
    }

    if (type === 'io') {
      return (
        <svg
          className="w-full h-full overflow-visible block"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <polygon
            points="12,1 99,1 88,99 1,99"
            fill={style.fill}
            stroke={style.stroke}
            strokeWidth={style.strokeWidth}
            strokeDasharray={strokeDash}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      );
    }

    // Pure text node
    return (
      <div
        className={`w-full h-full rounded-[5px] ${
          selected ? 'border border-dashed border-[#2563EB]' : 'border border-transparent hover:border-[#D1D5DB]'
        }`}
      />
    );
  };

  return (
    <div
      className="group relative select-none"
      style={{ width, height }}
      onDoubleClick={(e) => {
        if (!canEdit || activeTool === 'comment') return;
        e.stopPropagation();
        setEditingNodeId(id);
      }}
    >
      {/* Resizer handles */}
      {canEdit && (
        <NodeResizer
          isVisible={selected && !isEditing}
          minWidth={isFrame ? 200 : 72}
          minHeight={isFrame ? 140 : 32}
          lineStyle={{ borderColor: '#2563EB', borderWidth: 1 }}
          handleStyle={{
            width: 7,
            height: 7,
            borderRadius: 2,
            background: '#FFFFFF',
            border: '1.5px solid #2563EB',
          }}
          onResizeEnd={(_e, params) => {
            onResizeEnd(id, params.width, params.height, params.x, params.y);
          }}
        />
      )}

      {/* Remote collaborator selection outline & name tag */}
      {remotePeer && (
        <>
          <div
            className="pointer-events-none absolute -inset-[3px] rounded-[9px]"
            style={{ border: `1.5px solid ${remotePeer.color}` }}
          />
          <div
            className="pointer-events-none absolute -top-5 left-0 px-1.5 py-0.5 rounded text-[10px] font-medium text-white leading-tight whitespace-nowrap"
            style={{ background: remotePeer.color }}
          >
            {remotePeer.name}
          </div>
        </>
      )}

      {/* Local selection ring for non-resizer visual clarity */}
      {selected && !canEdit && (
        <div className="pointer-events-none absolute -inset-[2px] rounded-[8px] border border-[#2563EB]" />
      )}

      {/* Shape geometry */}
      <div className="absolute inset-0">{renderShapeBackground()}</div>

      {/* Text content or inline editor */}
      {isFrame ? (
        <div className="absolute top-2 left-3 right-3">
          {isEditing ? (
            <input
              type="text"
              value={model.text}
              autoFocus
              onChange={(e) => onTextChange(id, e.target.value)}
              onBlur={() => setEditingNodeId(null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  setEditingNodeId(null);
                }
                e.stopPropagation();
              }}
              className="w-full bg-white/90 text-[12px] font-medium text-[#475569] px-1.5 py-0.5 rounded border border-[#93C5FD] outline-none"
            />
          ) : (
            <span className="text-[12px] font-medium text-[#64748B]">
              {model.text || t('canvas.frameFallback')}
            </span>
          )}
        </div>
      ) : (
        <div
          className={`absolute inset-0 flex items-center ${alignClass} ${
            type === 'decision'
              ? 'px-7 py-3'
              : type === 'io'
                ? 'px-6 py-1.5'
                : type === 'subprocess'
                  ? 'px-5 py-1.5'
                  : 'px-3 py-1.5'
          }`}
        >
          {isEditing ? (
            <textarea
              ref={textareaRef}
              value={model.text}
              rows={1}
              onChange={(e) => onTextChange(id, e.target.value)}
              onBlur={() => setEditingNodeId(null)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setEditingNodeId(null);
                } else if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  setEditingNodeId(null);
                }
                e.stopPropagation();
              }}
              style={{
                color: style.textColor,
                textAlign: style.textAlign,
              }}
              className="nodrag nowheel w-full resize-none bg-transparent text-[14px] font-medium leading-[1.4] outline-none"
            />
          ) : (
            <div
              className="w-full text-[14px] font-medium leading-[1.4] whitespace-pre-wrap break-words overflow-hidden"
              style={{
                color: style.textColor,
                textAlign: style.textAlign,
              }}
            >
              {model.text}
            </div>
          )}
        </div>
      )}

      {/* Four-direction connection handles (hidden until hover or connector tool) */}
      {!isFrame &&
        HANDLE_SPECS.map((h) => (
          <Handle
            key={h.id}
            id={h.id}
            type="source"
            position={h.pos}
            isConnectable={canEdit}
            className={
              activeTool === 'connector'
                ? '!opacity-100'
                : '!opacity-0 group-hover:!opacity-100'
            }
          />
        ))}

      {/* Four-direction '+' quick-extend downstream node buttons */}
      {showQuickExtend &&
        HANDLE_SPECS.map((h) => (
          <button
            key={`ext-${h.id}`}
            type="button"
            title={t('canvas.quickExtend')}
            onClick={(e) => {
              e.stopPropagation();
              onQuickExtend(id, h.id);
            }}
            className={`nodrag absolute ${QUICK_EXTEND_POS[h.id]} w-5 h-5 rounded-full bg-white border border-[#CBD5E1] text-[#64748B] hover:border-[#2563EB] hover:text-[#2563EB] hover:bg-[#EFF6FF] shadow-xs flex items-center justify-center opacity-70 hover:opacity-100 transition`}
          >
            <Plus className="w-3 h-3" />
          </button>
        ))}
    </div>
  );
}

export const BaseFlowNode = memo(BaseFlowNodeInner);

export const FLOW_NODE_TYPES = {
  startEnd: BaseFlowNode,
  process: BaseFlowNode,
  decision: BaseFlowNode,
  io: BaseFlowNode,
  subprocess: BaseFlowNode,
  text: BaseFlowNode,
  frame: BaseFlowNode,
} as const;
