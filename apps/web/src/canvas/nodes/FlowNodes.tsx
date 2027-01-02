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
  lineDasharray,
  freedrawSvgPath,
  pointsToPath,
  roughEllipsePath,
  roughRectPath,
  getNodeKindSpec,
  getDiagramTypeSpec,
  NODE_KINDS,
  type FlowNodeModel,
  type HandlePosition,
} from '@looma/shared';
import { useTranslation } from 'react-i18next';
import { useEditorStore } from '../../stores/useEditorStore';
import { cssFill, nodeFontFamily } from '../shapePaint';

export interface CustomFlowNodeData extends Record<string, unknown> {
  model: FlowNodeModel;
  onTextChange: (nodeId: string, text: string) => void;
  onResizeStart: (nodeId: string) => void;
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

function BaseFlowNodeInner({ id, data, selected, width: liveWidth, height: liveHeight }: NodeProps) {
  const { t } = useTranslation();
  const { model, onTextChange, onResizeStart, onResizeEnd, onQuickExtend } =
    data as CustomFlowNodeData;

  const myRole = useEditorStore((s) => s.myRole);
  const editingNodeId = useEditorStore((s) => s.editingNodeId);
  const setEditingNodeId = useEditorStore((s) => s.setEditingNodeId);
  const selectedCount = useEditorStore((s) => s.selectedNodeIds.length);
  const activeTool = useEditorStore((s) => s.activeTool);
  const remotePeer = useEditorStore((s) =>
    s.peers.find((p) => p.selectedNodeIds.includes(id)),
  );
  const diagramType = useEditorStore((s) => s.diagramType);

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
    if (!getNodeKindSpec(model.type).interaction.autoGrowText) {
      return;
    }
    const scrollH = textareaRef.current.scrollHeight + 18;
    if (scrollH > model.height + 2) {
      onResizeEnd(id, model.width, scrollH, model.x, model.y);
    }
  }, [model.text, isEditing, id, model.height, model.width, model.x, model.y, model.type, onResizeEnd]);

  const { style, type } = model;
  const width = liveWidth ?? model.width;
  const height = liveHeight ?? model.height;
  const strokeDash = lineDasharray(style.lineStyle);
  const kindSpec = getNodeKindSpec(type);
  const typeFeatures = getDiagramTypeSpec(diagramType).features;
  const isFrame = kindSpec.interaction.container;
  const isLinear = type === 'freedraw' || type === 'line';
  const showQuickExtend =
    selected &&
    selectedCount === 1 &&
    canEdit &&
    !isEditing &&
    typeFeatures.quickExtend &&
    kindSpec.interaction.quickExtend &&
    activeTool === 'select';

  const alignClass =
    style.textAlign === 'left'
      ? 'text-left justify-start'
      : style.textAlign === 'right'
        ? 'text-right justify-end'
        : 'text-center justify-center';

  const fillCss = cssFill(style);
  const strokeColor = selected ? '#2563EB' : style.stroke;
  const borderCss = `${style.strokeWidth}px ${style.lineStyle === 'dotted' ? 'dotted' : style.lineStyle} ${strokeColor}`;
  const roughness = style.roughness ?? 0;
  const svgFill = style.fillStyle === 'none' ? 'none' : style.fill;

  const renderRoughPath = (d: string) => (
    <svg className="w-full h-full overflow-visible block" viewBox={`0 0 ${width} ${height}`}>
      <path
        d={d}
        fill={svgFill}
        stroke={strokeColor}
        strokeWidth={style.strokeWidth}
        strokeDasharray={strokeDash}
        strokeLinejoin="round"
      />
    </svg>
  );

  const renderShapeBackground = () => {
    const render = kindSpec.render;
    if (render === 'frame' || render === 'pool' || render === 'lane' || render === 'ganttAxis') {
      return (
        <div
          className="w-full h-full rounded-[10px] transition-colors relative"
          style={{
            background: fillCss,
            border: `${style.strokeWidth}px ${render === 'frame' ? 'dashed' : 'solid'} ${strokeColor}`,
          }}
        >
          {(render === 'pool' || render === 'lane') && (
            <div
              className="absolute left-0 top-0 bottom-0 w-7 rounded-l-[10px]"
              style={{ background: strokeColor, opacity: 0.08 }}
            />
          )}
        </div>
      );
    }

    if (render === 'capsule' || type === 'startEnd') {
      if (roughness > 0) {
        return renderRoughPath(
          roughEllipsePath(width / 2, height / 2, width / 2, height / 2, id, roughness),
        );
      }
      return (
        <div
          className="w-full h-full rounded-full"
          style={{
            background: fillCss,
            border: borderCss,
          }}
        />
      );
    }

    if (render === 'ellipse' || type === 'ellipse') {
      if (roughness > 0) {
        return renderRoughPath(
          roughEllipsePath(width / 2, height / 2, width / 2, height / 2, id, roughness),
        );
      }
      return (
        <div
          className="w-full h-full"
          style={{
            background: fillCss,
            border: borderCss,
            borderRadius: '50%',
          }}
        />
      );
    }

    if (
      type === 'process' ||
      type === 'rect' ||
      type === 'topic' ||
      type === 'bpmnTask' ||
      type === 'ganttTask' ||
      type === 'sticky' ||
      type === 'embed'
    ) {
      if (roughness > 0) {
        return renderRoughPath(roughRectPath(1, 1, width - 2, height - 2, id, roughness));
      }
      return (
        <div
          className={`w-full h-full ${type === 'sticky' ? 'rounded-[4px] shadow-[0_1px_4px_rgba(0,0,0,0.06)]' : 'rounded-[7px]'}`}
          style={{
            background: fillCss,
            border: borderCss,
          }}
        />
      );
    }

    if (type === 'image') {
      const crop = model.crop;
      return (
        <div className="w-full h-full overflow-hidden rounded-[6px] bg-[#F3F4F6] border border-[#E5E7EB]">
          {model.imageSrc ? (
            <img
              src={model.imageSrc}
              alt=""
              draggable={false}
              className="w-full h-full object-cover pointer-events-none"
              style={
                crop
                  ? {
                      objectFit: 'none',
                      objectPosition: `${-crop.x * 100}% ${-crop.y * 100}%`,
                      width: `${100 / crop.width}%`,
                      height: `${100 / crop.height}%`,
                      maxWidth: 'none',
                    }
                  : undefined
              }
            />
          ) : null}
        </div>
      );
    }

    if (type === 'freedraw' || type === 'line') {
      const pts =
        model.points && model.points.length >= 2
          ? model.points
          : [
              { x: 0, y: height / 2 },
              { x: width, y: height / 2 },
            ];
      const paint = selected ? '#2563EB' : style.stroke;
      if (type === 'freedraw') {
        const d = freedrawSvgPath(pts, style.strokeWidth);
        return (
          <svg className="w-full h-full overflow-visible block" viewBox={`0 0 ${width} ${height}`}>
            <path d={d} fill={paint} stroke="none" />
          </svg>
        );
      }
      const d = pointsToPath(pts);
      return (
        <svg className="w-full h-full overflow-visible block" viewBox={`0 0 ${width} ${height}`}>
          <path
            d={d}
            fill="none"
            stroke={paint}
            strokeWidth={style.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={strokeDash}
            markerEnd={model.arrowEnd ? 'url(#rf-arrowClosed-1F2937)' : undefined}
          />
        </svg>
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

    if (render === 'diamond' || render === 'bpmnGateway' || render === 'bpmnParallel' || render === 'ganttMilestone') {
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
          {(render === 'bpmnGateway' || render === 'bpmnParallel') && (
            <text
              x="50"
              y="58"
              textAnchor="middle"
              fontSize="28"
              fill={style.textColor}
            >
              {render === 'bpmnParallel' ? '+' : '×'}
            </text>
          )}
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

    if (render === 'umlClass' || render === 'orgPerson' || render === 'erEntity' || render === 'umlPackage' || render === 'umlNote' || render === 'umlComponent') {
      return (
        <div
          className="w-full h-full rounded-[7px] relative overflow-hidden"
          style={{ background: fillCss, border: borderCss }}
        >
          {(render === 'umlClass' || render === 'orgPerson') && (
            <div className="absolute left-0 right-0 top-[28px] h-px" style={{ background: strokeColor }} />
          )}
          {render === 'umlClass' && (
            <div className="absolute left-0 right-0 top-[62%] h-px" style={{ background: strokeColor }} />
          )}
          {render === 'umlPackage' && (
            <div
              className="absolute left-0 top-0 h-[18px] w-[72px] rounded-tl-[7px]"
              style={{ borderRight: borderCss, borderBottom: borderCss, background: fillCss }}
            />
          )}
          {render === 'umlNote' && (
            <div
              className="absolute top-0 right-0 w-0 h-0"
              style={{
                borderTop: `12px solid ${strokeColor}`,
                borderLeft: '12px solid transparent',
              }}
            />
          )}
        </div>
      );
    }

    if (render === 'umlActor') {
      return (
        <svg className="w-full h-full overflow-visible block" viewBox="0 0 72 112">
          <circle cx="36" cy="16" r="10" fill={style.fill === 'transparent' ? 'none' : style.fill} stroke={strokeColor} strokeWidth={style.strokeWidth} />
          <path d="M36 26v36M18 40h36M22 86 36 62l14 24" fill="none" stroke={strokeColor} strokeWidth={style.strokeWidth} />
        </svg>
      );
    }

    if (render === 'bpmnEvent' || render === 'bpmnEnd') {
      return (
        <div
          className="w-full h-full rounded-full"
          style={{
            background: fillCss,
            border: `${render === 'bpmnEnd' ? Math.max(style.strokeWidth, 3) : style.strokeWidth}px solid ${strokeColor}`,
          }}
        />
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
      style={{ width, height, opacity: style.opacity ?? 1 }}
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
          minWidth={kindSpec.defaults.minWidth}
          minHeight={kindSpec.defaults.minHeight}
          lineStyle={{ borderColor: '#2563EB', borderWidth: 1 }}
          handleStyle={{
            width: 7,
            height: 7,
            borderRadius: 2,
            background: '#FFFFFF',
            border: '1.5px solid #2563EB',
          }}
          onResizeStart={() => {
            onResizeStart(id);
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
              {model.text || t(`toolbar.${type}`, { defaultValue: t('canvas.frameFallback') })}
            </span>
          )}
        </div>
      ) : (
        <div
          className={`absolute inset-0 flex ${
            type === 'umlActor'
              ? 'items-end justify-center pb-0.5'
              : type === 'umlClass' || type === 'orgPerson'
                ? `items-start pt-8 ${alignClass}`
                : `items-center ${alignClass}`
          } ${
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
              className="nodrag nowheel w-full resize-none bg-transparent font-medium leading-[1.4] outline-none"
              style={{
                color: style.textColor,
                textAlign: style.textAlign,
                fontSize: style.fontSize ?? 14,
                fontFamily: nodeFontFamily(style),
              }}
            />
          ) : type === 'embed' && model.embedUrl ? (
            <iframe
              title={model.embedUrl}
              src={model.embedUrl}
              className="nodrag nowheel w-full h-full rounded-[6px] bg-white"
              sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
              referrerPolicy="no-referrer"
            />
          ) : type === 'image' || type === 'freedraw' || type === 'line' ? null : (
            <div
              className={`w-full font-medium leading-[1.4] whitespace-pre-wrap break-words overflow-hidden ${
                type === 'sticky' ? 'self-start pt-2' : ''
              }`}
              style={{
                color: style.textColor,
                textAlign: style.textAlign,
                fontSize: style.fontSize ?? 14,
                fontFamily: nodeFontFamily(style),
              }}
            >
              {model.text}
            </div>
          )}
        </div>
      )}

      {model.hyperlink && (
        <a
          href={model.hyperlink}
          target="_blank"
          rel="noreferrer"
          className="nodrag absolute -top-2 -right-2 w-5 h-5 rounded-full bg-white border border-[#BFDBFE] text-[#2563EB] text-[10px] flex items-center justify-center"
          title={model.hyperlink}
          onClick={(e) => e.stopPropagation()}
        >
          ↗
        </a>
      )}

      {/* Four-direction connection handles (hidden until hover or connector tool) */}
      {kindSpec.interaction.connectable &&
        type !== 'freedraw' &&
        type !== 'line' &&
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

export const FLOW_NODE_TYPES = Object.fromEntries(
  NODE_KINDS.map((kind) => [kind, BaseFlowNode]),
);
