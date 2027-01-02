import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getDiagramTypeSpec, type DocumentDetailDTO } from '@looma/shared';
import { FlowCanvas, type FlowCanvasHandle } from '../canvas/FlowCanvas';
import { useYjsDocument } from '../collab/useYjsDocument';
import { BottomControls } from '../components/BottomControls';
import { AiSketchImportModal } from '../components/AiSketchImportModal';
import { ExportModal } from '../components/ExportModal';
import { GuestNicknameModal } from '../components/GuestNicknameModal';
import { LeftToolbar } from '../components/LeftToolbar';
import { RightDrawer } from '../components/RightDrawer';
import { ShareModal } from '../components/ShareModal';
import { TopBar } from '../components/TopBar';
import { VersionDrawer } from '../components/VersionDrawer';
import { translateErrorCode } from '../i18n/errors';
import { api, ApiError } from '../lib/api';
import { Link } from '../lib/router';
import { useAuthStore } from '../stores/useAuthStore';
import { useCommentStore } from '../stores/useCommentStore';
import { useEditorStore } from '../stores/useEditorStore';

interface EditorPageProps {
  docId: string;
  shareToken: string | null;
}

export function EditorPage({ docId, shareToken }: EditorPageProps) {
  const { t } = useTranslation();
  const actor = useAuthStore((s) => s.actor);
  const guestToken = useAuthStore((s) => s.guestToken);
  const authLoading = useAuthStore((s) => s.loading);

  const myRole = useEditorStore((s) => s.myRole);
  const setMyRole = useEditorStore((s) => s.setMyRole);
  const docTitle = useEditorStore((s) => s.docTitle);
  const setDocTitle = useEditorStore((s) => s.setDocTitle);
  const setDiagramType = useEditorStore((s) => s.setDiagramType);
  const patchCurrentEdgeStyle = useEditorStore((s) => s.patchCurrentEdgeStyle);
  const diagramType = useEditorStore((s) => s.diagramType);
  const selectedNodeIds = useEditorStore((s) => s.selectedNodeIds);
  const toastMessage = useEditorStore((s) => s.toastMessage);
  const showToast = useEditorStore((s) => s.showToast);
  const permissionNotice = useEditorStore((s) => s.permissionNotice);
  const setPermissionNotice = useEditorStore((s) => s.setPermissionNotice);
  const resetForDocument = useEditorStore((s) => s.resetForDocument);

  const loadComments = useCommentStore((s) => s.loadComments);
  const clearComments = useCommentStore((s) => s.clear);

  const [docMeta, setDocMeta] = useState<DocumentDetailDTO | null>(null);
  const [loadError, setLoadError] = useState<{
    status: number;
    message: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const [shareOpen, setShareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [aiSketchOpen, setAiSketchOpen] = useState(false);
  const [guestModalOpen, setGuestModalOpen] = useState(false);

  const canvasRef = useRef<FlowCanvasHandle>(null);

  const loadDocument = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const detail = await api.getDocument(docId, shareToken);
      setDocMeta(detail);
      setMyRole(detail.myRole);
      setDocTitle(detail.title);
      const nextType = detail.diagramType ?? 'flowchart';
      setDiagramType(nextType);
      patchCurrentEdgeStyle(getDiagramTypeSpec(nextType).defaultEdge);

      await loadComments(docId, shareToken);

      // Guests can view a share link; nickname is optional for presence only.
      if (!useAuthStore.getState().actor && detail.allowGuest && detail.myRole === 'viewer') {
        setGuestModalOpen(true);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setLoadError({
          status: err.status,
          message: translateErrorCode(err.code, err.message, err.status),
        });
      } else {
        setLoadError({ status: 500, message: t('editor.loadFailed') });
      }
    } finally {
      setLoading(false);
    }
  }, [docId, shareToken, setMyRole, setDocTitle, setDiagramType, patchCurrentEdgeStyle, loadComments, t]);

  useEffect(() => {
    resetForDocument();
    clearComments();
    if (!authLoading) {
      void loadDocument();
    }
  }, [docId, shareToken, authLoading, actor?.id, loadDocument, resetForDocument, clearComments]);

  const yjs = useYjsDocument({
    docId,
    shareToken,
    actor,
    guestToken,
    role: myRole,
    enabled: Boolean(docMeta) && myRole !== 'none',
  });

  const handleRenameTitle = useCallback(
    async (nextTitle: string) => {
      await api.updateDocument(docId, { title: nextTitle }, shareToken);
      setDocTitle(nextTitle);
      setDocMeta((prev) => (prev ? { ...prev, title: nextTitle } : prev));
      showToast(t('editor.titleUpdated'));
    },
    [docId, shareToken, setDocTitle, showToast, t],
  );

  const handleShareUpdated = useCallback(
    (patch: Partial<DocumentDetailDTO>) => {
      setDocMeta((prev) => (prev ? { ...prev, ...patch } : prev));
    },
    [],
  );

  if (loading || authLoading) {
    return (
      <div className="h-screen w-screen bg-[#FAFAFA] flex items-center justify-center text-[13.5px] text-[#6B7280]">
        {t('editor.loading')}
      </div>
    );
  }

  if (loadError || myRole === 'none' || !docMeta) {
    return (
      <div className="h-screen w-screen bg-[#FAFAFA] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E5E7EB] rounded-xl p-6 text-center shadow-xs">
          <AlertCircle className="w-8 h-8 text-[#D97706] mx-auto mb-3" />
          <h2 className="text-[16px] font-semibold text-[#111827]">
            {loadError?.status === 404 ? t('editor.missingTitle') : t('editor.deniedTitle')}
          </h2>
          <p className="text-[13px] text-[#6B7280] mt-2 leading-relaxed">
            {permissionNotice ||
              loadError?.message ||
              t('editor.deniedBody')}
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            {!actor && (
              <button
                type="button"
                onClick={() => setGuestModalOpen(true)}
                className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium"
              >
                {t('editor.retryNickname')}
              </button>
            )}
            <Link
              to="/app"
              className="h-9 px-4 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#374151] text-[13px] font-medium flex items-center"
            >
              {t('editor.backToWorkspace')}
            </Link>
          </div>
        </div>
        <GuestNicknameModal
          open={guestModalOpen}
          onOpenChange={setGuestModalOpen}
          onCompleted={() => void loadDocument()}
        />
      </div>
    );
  }

  return (
    <ReactFlowProvider>
      <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#FAFAFA]">
        <TopBar
          onRenameTitle={handleRenameTitle}
          onOpenShare={() => setShareOpen(true)}
          onOpenExport={() => setExportOpen(true)}
          onOpenVersions={() => setVersionsOpen(true)}
          onOpenAiSketch={() => setAiSketchOpen(true)}
          showAi={getDiagramTypeSpec(diagramType).features.aiDiagram}
          onOpenGuestModal={() => setGuestModalOpen(true)}
        />

        {permissionNotice && (
          <div className="bg-[#FEF3C7] border-b border-[#FDE68A] px-4 py-1.5 text-[12.5px] text-[#92400E] flex items-center justify-between">
            <span>{permissionNotice}</span>
            <button
              type="button"
              onClick={() => setPermissionNotice(null)}
              className="text-[12px] underline ml-4"
            >
              {t('editor.gotIt')}
            </button>
          </div>
        )}

        <div className="flex-1 flex min-h-0 relative">
          <div className="flex-1 relative min-w-0">
            <LeftToolbar />

            <FlowCanvas
              ref={canvasRef}
              docId={docId}
              shareToken={shareToken}
              yjs={yjs}
              members={docMeta.members}
              onNeedGuestName={() => setGuestModalOpen(true)}
            />

            <BottomControls
              onUndo={yjs.undo}
              onRedo={yjs.redo}
              onZoomIn={() => canvasRef.current?.zoomIn()}
              onZoomOut={() => canvasRef.current?.zoomOut()}
              onResetZoom={() => canvasRef.current?.resetZoom()}
              onFitView={() => canvasRef.current?.fitToContent()}
            />
          </div>

          <RightDrawer
            shareToken={shareToken}
            yjs={yjs}
            onFocusThread={(thread) => canvasRef.current?.focusThread(thread)}
            onNeedGuestName={() => setGuestModalOpen(true)}
          />
        </div>

        <ShareModal
          open={shareOpen}
          onOpenChange={setShareOpen}
          docId={docId}
          myRole={myRole}
          initialLinkToken={docMeta.linkToken}
          initialLinkPermission={docMeta.linkPermission}
          initialAllowGuest={docMeta.allowGuest}
          members={docMeta.members}
          onUpdated={handleShareUpdated}
        />

        <ExportModal
          open={exportOpen}
          onOpenChange={setExportOpen}
          title={docTitle}
          myRole={myRole}
          nodes={yjs.nodes}
          edges={yjs.edges}
          selectedNodeIds={selectedNodeIds}
          diagramType={diagramType}
          onImport={yjs.importDiagram}
        />

        <VersionDrawer
          open={versionsOpen}
          onClose={() => setVersionsOpen(false)}
          docId={docId}
          shareToken={shareToken}
          myRole={myRole}
        />

        <AiSketchImportModal
          open={aiSketchOpen}
          onOpenChange={setAiSketchOpen}
          mode="editor"
          docId={docId}
          shareToken={shareToken}
          diagramType={diagramType}
          hasExistingNodes={yjs.nodes.length > 0}
          onApply={({ nodes, edges, insertMode }) => {
            yjs.importDiagram(nodes, edges, { mode: insertMode });
            showToast(
              t('editor.aiApplied', {
                nodes: nodes.filter((n) => n.type !== 'frame').length,
                edges: edges.length,
              }),
            );
            setTimeout(() => {
              canvasRef.current?.fitToContent();
            }, 120);
          }}
        />

        <GuestNicknameModal
          open={guestModalOpen}
          onOpenChange={setGuestModalOpen}
          title={t('guest.joinTitle')}
          description={t('guest.joinDescription')}
        />

        {toastMessage && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 px-3.5 py-2 rounded-lg bg-[#1F2937] text-white text-[12.5px] shadow-md z-50 pointer-events-none">
            {toastMessage}
          </div>
        )}
      </div>
    </ReactFlowProvider>
  );
}
