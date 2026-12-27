import React, { memo, useEffect, useRef } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type EdgeProps,
} from '@xyflow/react';
import { hasMinRole, lineDasharray, type ArrowType, type FlowEdgeModel } from '@looma/shared';
import { useTranslation } from 'react-i18next';
import { useEditorStore } from '../../stores/useEditorStore';

export interface CustomFlowEdgeData extends Record<string, unknown> {
  model: FlowEdgeModel;
  onLabelChange: (edgeId: string, label: string) => void;
}

function markerId(arrow: ArrowType, stroke: string): string | undefined {
  if (arrow === 'none') return undefined;
  const clean = stroke.replace(/[^a-zA-Z0-9]/g, '') || 'default';
  return `url(#rf-${arrow}-${clean})`;
}

function FlowEdgeInner(props: EdgeProps) {
  const { t } = useTranslation();
  const {
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    selected,
    data,
  } = props;
  const { model, onLabelChange } = data as CustomFlowEdgeData;

  const myRole = useEditorStore((s) => s.myRole);
  const editingEdgeId = useEditorStore((s) => s.editingEdgeId);
  const setEditingEdgeId = useEditorStore((s) => s.setEditingEdgeId);
  const canEdit = hasMinRole(myRole, 'editor');
  const isEditing = editingEdgeId === id && canEdit;

  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const pathParams = {
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  };

  let edgePath = '';
  let labelX = (sourceX + targetX) / 2;
  let labelY = (sourceY + targetY) / 2;

  if (model.routeType === 'straight') {
    [edgePath, labelX, labelY] = getStraightPath(pathParams);
  } else if (model.routeType === 'bezier') {
    [edgePath, labelX, labelY] = getBezierPath(pathParams);
  } else {
    [edgePath, labelX, labelY] = getSmoothStepPath({
      ...pathParams,
      borderRadius: 8,
    });
  }

  const stroke = selected ? '#2563EB' : model.stroke || '#4B5563';

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerStart={markerId(model.startArrow, stroke)}
        markerEnd={markerId(model.endArrow, stroke)}
        style={{
          stroke,
          strokeWidth: model.strokeWidth || 1.5,
          strokeDasharray: lineDasharray(model.lineStyle),
          opacity: model.opacity ?? 1,
        }}
      />

      {/* Wide invisible hit target for easy double-click label creation */}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={16}
        className="react-flow__edge-interaction cursor-pointer"
        onDoubleClick={(e) => {
          if (!canEdit) return;
          e.stopPropagation();
          setEditingEdgeId(id);
        }}
      />

      {(model.label || isEditing) && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className="nodrag nopan"
            onDoubleClick={(e) => {
              if (!canEdit) return;
              e.stopPropagation();
              setEditingEdgeId(id);
            }}
          >
            {isEditing ? (
              <input
                ref={inputRef}
                type="text"
                value={model.label}
                placeholder={t('canvas.branchPlaceholder')}
                onChange={(e) => onLabelChange(id, e.target.value)}
                onBlur={() => setEditingEdgeId(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') {
                    setEditingEdgeId(null);
                  }
                  e.stopPropagation();
                }}
                className="w-24 text-center text-[12.5px] bg-white text-[#1F2937] border border-[#2563EB] rounded px-1.5 py-0.5 outline-none shadow-xs"
              />
            ) : (
              <span className="inline-block px-1.5 py-0.5 rounded bg-[#FAFAFA]/95 text-[12.5px] text-[#4B5563] border border-transparent hover:border-[#D1D5DB] cursor-pointer">
                {model.label}
              </span>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const FlowEdge = memo(FlowEdgeInner);

export const FLOW_EDGE_TYPES = {
  flow: FlowEdge,
} as const;
