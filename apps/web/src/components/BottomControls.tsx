import React from 'react';
import {
  Grid3X3,
  Magnet,
  Maximize2,
  Minus,
  Plus,
  Redo2,
  Undo2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { hasMinRole } from '@looma/shared';
import { useEditorStore } from '../stores/useEditorStore';

interface BottomControlsProps {
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitView: () => void;
}

export function BottomControls({
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitView,
}: BottomControlsProps) {
  const { t } = useTranslation();
  const myRole = useEditorStore((s) => s.myRole);
  const canUndo = useEditorStore((s) => s.canUndo);
  const canRedo = useEditorStore((s) => s.canRedo);
  const zoom = useEditorStore((s) => s.zoom);
  const gridVisible = useEditorStore((s) => s.gridVisible);
  const snapToGrid = useEditorStore((s) => s.snapToGrid);
  const toggleGridVisible = useEditorStore((s) => s.toggleGridVisible);
  const toggleSnapToGrid = useEditorStore((s) => s.toggleSnapToGrid);

  const canEdit = hasMinRole(myRole, 'editor');

  return (
    <div className="absolute left-4 bottom-4 z-40 h-9 bg-white border border-[#E5E7EB] rounded-lg shadow-[0_2px_10px_rgba(0,0,0,0.05)] px-1.5 flex items-center gap-0.5 text-[#4B5563]">
      {canEdit && (
        <>
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title={t('controls.undo')}
            className="w-7 h-7 rounded flex items-center justify-center hover:bg-[#F3F4F6] disabled:opacity-35"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title={t('controls.redo')}
            className="w-7 h-7 rounded flex items-center justify-center hover:bg-[#F3F4F6] disabled:opacity-35"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-[#E5E7EB] mx-1" />
        </>
      )}

      <button
        type="button"
        onClick={onZoomOut}
        title={t('controls.zoomOut')}
        className="w-7 h-7 rounded flex items-center justify-center hover:bg-[#F3F4F6]"
      >
        <Minus className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onResetZoom}
        title={t('controls.resetZoom')}
        className="px-1.5 h-7 rounded text-[12px] font-medium tabular-nums hover:bg-[#F3F4F6] min-w-[44px]"
      >
        {Math.round(zoom * 100)}%
      </button>
      <button
        type="button"
        onClick={onZoomIn}
        title={t('controls.zoomIn')}
        className="w-7 h-7 rounded flex items-center justify-center hover:bg-[#F3F4F6]"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onFitView}
        title={t('controls.fit')}
        className="w-7 h-7 rounded flex items-center justify-center hover:bg-[#F3F4F6]"
      >
        <Maximize2 className="w-3.5 h-3.5" />
      </button>

      <div className="w-px h-4 bg-[#E5E7EB] mx-1" />

      <button
        type="button"
        onClick={toggleGridVisible}
        title={gridVisible ? t('controls.hideGrid') : t('controls.showGrid')}
        className={`w-7 h-7 rounded flex items-center justify-center ${
          gridVisible
            ? 'bg-[#EFF6FF] text-[#2563EB]'
            : 'hover:bg-[#F3F4F6] text-[#9CA3AF]'
        }`}
      >
        <Grid3X3 className="w-3.5 h-3.5" />
      </button>

      {canEdit && (
        <button
          type="button"
          onClick={toggleSnapToGrid}
          title={snapToGrid ? t('controls.snapOff') : t('controls.snapOn')}
          className={`w-7 h-7 rounded flex items-center justify-center ${
            snapToGrid
              ? 'bg-[#EFF6FF] text-[#2563EB]'
              : 'hover:bg-[#F3F4F6] text-[#9CA3AF]'
          }`}
        >
          <Magnet className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
