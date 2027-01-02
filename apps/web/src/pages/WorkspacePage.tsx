import React, { useCallback, useEffect, useState } from 'react';
import {
  Copy,
  FilePlus2,
  FolderOpen,
  LogOut,
  MoreHorizontal,
  Plus,
  RotateCcw,
  ScanLine,
  Search,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useTranslation } from 'react-i18next';
import {
  WORKSPACE_PATH,
  canvasPath,
  untitledDocumentTitle,
  type DiagramType,
  type DocumentSummaryDTO,
} from '@looma/shared';
import { AiSketchImportModal } from '../components/AiSketchImportModal';
import { CreateDiagramDialog } from '../components/CreateDiagramDialog';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { UnderlineTabs } from '../components/UnderlineTabs';
import { WorkspaceSwitcher } from '../components/WorkspaceSwitcher';
import { formatDateTime } from '../i18n/format';
import { currentLocale } from '../i18n';
import { api } from '../lib/api';
import { Link, navigate } from '../lib/router';
import { useAuthStore } from '../stores/useAuthStore';

type TabKey = 'all' | 'mine' | 'shared' | 'trash';

const TAB_KEYS: TabKey[] = ['all', 'mine', 'shared', 'trash'];

export function WorkspacePage({ orgId }: { orgId?: string | null }) {
  const { t } = useTranslation();
  const actor = useAuthStore((s) => s.actor);
  const authLoading = useAuthStore((s) => s.loading);
  const logout = useAuthStore((s) => s.logout);
  const registered = actor?.type === 'user';
  const workspace = orgId
    ? { type: 'organization' as const, id: orgId }
    : { type: 'personal' as const };

  const [tab, setTab] = useState<TabKey>('all');
  const [query, setQuery] = useState('');
  const [docs, setDocs] = useState<DocumentSummaryDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [aiSketchOpen, setAiSketchOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2400);
  };

  const fetchDocs = useCallback(async () => {
    if (!registered) {
      setDocs([]);
      return;
    }
    setLoading(true);
    try {
      const list = await api.listDocuments(
        tab,
        query.trim() || undefined,
        workspace,
      );
      setDocs(list);
    } finally {
      setLoading(false);
    }
  }, [registered, tab, query, orgId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchDocs();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchDocs]);

  const handleCreate = async (
    template: 'blank' | 'registration-demo',
    diagramType: DiagramType = 'flowchart',
  ) => {
    if (useAuthStore.getState().actor?.type !== 'user') {
      navigate(`/login?returnTo=${encodeURIComponent(WORKSPACE_PATH)}`);
      return;
    }
    setCreating(true);
    try {
      const res = await api.createDocument({
        title:
          template === 'registration-demo'
            ? t('workspace.demoDocTitle')
            : untitledDocumentTitle(currentLocale(), diagramType),
        template,
        diagramType,
        workspaceType: workspace.type,
        workspaceId: workspace.type === 'organization' ? workspace.id : undefined,
      });
      navigate(canvasPath(res.id));
    } finally {
      setCreating(false);
      setCreateOpen(false);
    }
  };

  const handleOpenAiSketch = () => {
    if (useAuthStore.getState().actor?.type !== 'user') {
      navigate(`/login?returnTo=${encodeURIComponent(WORKSPACE_PATH)}`);
      return;
    }
    setAiSketchOpen(true);
  };

  const commitRename = async (id: string) => {
    setRenamingId(null);
    const clean = renameText.trim();
    if (!clean) return;
    await api.updateDocument(id, { title: clean });
    setDocs((prev) =>
      prev.map((d) => (d.id === id ? { ...d, title: clean } : d)),
    );
    showNotice(t('workspace.renamed'));
  };

  const roleLabel = (role: DocumentSummaryDTO['myRole']) => {
    if (role === 'owner') return t('roles.owner');
    if (role === 'editor') return t('roles.editor');
    if (role === 'commenter') return t('roles.commenter');
    return t('roles.viewer');
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#1F2937] flex flex-col">
      <header className="h-[58px] bg-white border-b border-[#E5E7EB] px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
        <div className="flex items-center gap-2.5">
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src="/logo.png"
              alt="Looma Logo"
              className="w-7 h-7 rounded-md object-contain"
            />
            <div>
              <span className="text-[16px] font-semibold tracking-tight text-[#111827]">
                Looma
              </span>
              <span className="ml-2 text-[12px] text-[#9CA3AF] hidden sm:inline">
                {t('workspace.tagline')}
              </span>
            </div>
          </Link>
          {registered && <WorkspaceSwitcher orgId={orgId} />}
        </div>

        <div className="flex-1 max-w-md relative">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('workspace.searchPlaceholder')}
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] focus:bg-white focus:border-[#2563EB] text-[13px] outline-none transition"
          />
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            to="/docs"
            className="hidden h-8 items-center rounded-md px-2 text-[12.5px] text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] sm:flex"
          >
            {t('site.navDocs')}
          </Link>
          <LanguageSwitcher />
          {registered && (
            <Link
              to="/settings/models"
              className="flex h-8 items-center gap-1 rounded-md px-2 text-[12.5px] text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <Settings className="h-3.5 w-3.5" />
              {t('settings.title')}
            </Link>
          )}
          {authLoading ? (
            <span className="text-[12px] text-[#9CA3AF]">{t('common.loading')}</span>
          ) : registered && actor ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#F9FAFB] border border-[#E5E7EB]">
                <span
                  className="w-5 h-5 rounded-full text-[11px] font-semibold text-white flex items-center justify-center"
                  style={{ background: actor.color }}
                >
                  {actor.name.slice(0, 1)}
                </span>
                <span className="text-[12.5px] font-medium text-[#1F2937] max-w-[100px] truncate">
                  {actor.name}
                </span>
              </div>
              <button
                type="button"
                title={t('common.logout')}
                onClick={() => void logout()}
                className="h-8 px-2 rounded-md text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] flex items-center gap-1 text-[12px]"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="h-8 px-3 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[12.5px] font-medium text-[#374151] flex items-center"
              >
                {t('common.login')}
              </Link>
              <Link
                to="/register"
                className="h-8 px-3 rounded-md bg-[#1F2937] hover:bg-[#111827] text-white text-[12.5px] font-medium flex items-center"
              >
                {t('common.register')}
              </Link>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E5E7EB]">
          <div>
            <h1 className="text-[20px] font-semibold text-[#111827]">
              {orgId ? t('org.workspaceHeading') : t('workspace.heading')}
            </h1>
            <p className="text-[13px] text-[#6B7280] mt-1">
              {orgId ? t('org.workspaceSubtitle') : t('workspace.subtitle')}
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={creating}
              onClick={handleOpenAiSketch}
              className="h-9 px-3.5 rounded-lg border border-[#DBEAFE] bg-[#EFF6FF]/70 hover:bg-[#DBEAFE]/80 text-[13px] font-medium text-[#1D4ED8] flex items-center gap-1.5 transition"
            >
              <ScanLine className="w-4 h-4" />
              {t('workspace.aiCreate')}
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={() => void handleCreate('registration-demo')}
              className="h-9 px-3.5 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[13px] font-medium text-[#374151] flex items-center gap-1.5 transition"
            >
              <Sparkles className="w-4 h-4 text-[#2563EB]" />
              {t('workspace.fromTemplate')}
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={() => {
                if (useAuthStore.getState().actor?.type !== 'user') {
                  navigate(`/login?returnTo=${encodeURIComponent(WORKSPACE_PATH)}`);
                  return;
                }
                setCreateOpen(true);
              }}
              className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium flex items-center gap-1.5 transition shadow-xs"
            >
              <Plus className="w-4 h-4" />
              {t('workspace.createBlank')}
            </button>
          </div>
        </div>

        <div className="mt-5 mb-6">
          <UnderlineTabs
            value={tab}
            onChange={setTab}
            items={TAB_KEYS.map((id) => ({
              id,
              label: t(
                id === 'all'
                  ? 'workspace.tabAll'
                  : id === 'mine'
                    ? 'workspace.tabMine'
                    : id === 'shared'
                      ? 'workspace.tabShared'
                      : 'workspace.tabTrash',
              ),
            }))}
          />
        </div>

        {!registered ? (
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-12 text-center">
            <div className="w-12 h-12 rounded-xl bg-[#F3F4F6] text-[#4B5563] mx-auto flex items-center justify-center mb-3">
              <FilePlus2 className="w-6 h-6" />
            </div>
            <h2 className="text-[15px] font-semibold text-[#111827]">
              {t('workspace.guestTitle')}
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-1.5 max-w-md mx-auto">
              {t('workspace.guestSubtitle')}
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5">
              <Link
                to="/register"
                className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium flex items-center"
              >
                {t('workspace.emailRegister')}
              </Link>
              <Link
                to="/login"
                className="h-9 px-4 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[13px] text-[#374151] flex items-center"
              >
                {t('workspace.haveAccount')}
              </Link>
            </div>
          </div>
        ) : loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-56 rounded-xl bg-white border border-[#E5E7EB] animate-pulse"
              />
            ))}
          </div>
        ) : docs.length === 0 ? (
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-12 text-center">
            <FolderOpen className="w-8 h-8 text-[#CBD5E1] mx-auto mb-2.5" />
            <p className="text-[14px] text-[#6B7280]">
              {tab === 'trash'
                ? t('workspace.emptyTrash')
                : query
                  ? t('workspace.emptySearch')
                  : t('workspace.emptyDocs')}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {docs.map((doc) => (
              <div
                key={doc.id}
                className="group bg-white border border-[#E5E7EB] hover:border-[#CBD5E1] rounded-xl overflow-hidden transition flex flex-col"
              >
                <button
                  type="button"
                  disabled={tab === 'trash'}
                  onClick={() => navigate(canvasPath(doc.id))}
                  className="h-40 w-full bg-[#FAFAFA] border-b border-[#F3F4F6] flex items-center justify-center p-3 overflow-hidden relative cursor-pointer disabled:cursor-default"
                  style={{
                    backgroundImage:
                      'radial-gradient(#D8DCE2 1px, transparent 1px)',
                    backgroundSize: '16px 16px',
                  }}
                >
                  {doc.thumbnailSvg ? (
                    <div
                      className="w-full h-full flex items-center justify-center [&>svg]:max-w-full [&>svg]:max-h-full [&>svg]:w-auto [&>svg]:h-auto"
                      dangerouslySetInnerHTML={{ __html: doc.thumbnailSvg }}
                    />
                  ) : (
                    <span className="text-[12px] text-[#9CA3AF]">
                      {t('workspace.blankCanvas')}
                    </span>
                  )}
                </button>

                <div className="p-3.5 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {renamingId === doc.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        onBlur={() => void commitRename(doc.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void commitRename(doc.id);
                          if (e.key === 'Escape') setRenamingId(null);
                        }}
                        className="w-full h-7 px-1.5 text-[13.5px] font-medium border border-[#2563EB] rounded outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => tab !== 'trash' && navigate(canvasPath(doc.id))}
                        className="text-left text-[13.5px] font-medium text-[#111827] hover:text-[#2563EB] truncate block w-full"
                      >
                        {doc.title}
                      </button>
                    )}
                    <div className="mt-1 flex items-center gap-2 text-[11.5px] text-[#9CA3AF]">
                      <span>{t(`diagramType.${doc.diagramType ?? 'flowchart'}`)}</span>
                      <span>·</span>
                      <span>{formatDateTime(doc.updatedAt)}</span>
                      <span>·</span>
                      <span>{roleLabel(doc.myRole)}</span>
                    </div>
                  </div>

                  {tab === 'trash' ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title={t('workspace.restore')}
                        onClick={async () => {
                          await api.restoreDocument(doc.id);
                          setDocs((p) => p.filter((d) => d.id !== doc.id));
                          showNotice(t('workspace.restored'));
                        }}
                        className="p-1.5 rounded text-[#4B5563] hover:text-[#2563EB] hover:bg-[#EFF6FF]"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        title={t('workspace.purge')}
                        onClick={async () => {
                          await api.permanentDeleteDocument(doc.id);
                          setDocs((p) => p.filter((d) => d.id !== doc.id));
                          showNotice(t('workspace.purged'));
                        }}
                        className="p-1.5 rounded text-[#9CA3AF] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <DropdownMenu.Root>
                      <DropdownMenu.Trigger asChild>
                        <button
                          type="button"
                          className="p-1.5 rounded text-[#9CA3AF] hover:text-[#1F2937] hover:bg-[#F3F4F6]"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </DropdownMenu.Trigger>
                      <DropdownMenu.Portal>
                        <DropdownMenu.Content
                          align="end"
                          sideOffset={4}
                          className="w-36 bg-white border border-[#E5E7EB] rounded-lg shadow-md py-1 text-[12.5px] z-50"
                        >
                          <DropdownMenu.Item
                            onSelect={() => {
                              setRenamingId(doc.id);
                              setRenameText(doc.title);
                            }}
                            className="px-3 py-1.5 hover:bg-[#F3F4F6] cursor-pointer outline-none"
                          >
                            {t('workspace.rename')}
                          </DropdownMenu.Item>
                          <DropdownMenu.Item
                            onSelect={async () => {
                              const copy = await api.duplicateDocument(doc.id);
                              showNotice(t('workspace.duplicated'));
                              navigate(canvasPath(copy.id));
                            }}
                            className="px-3 py-1.5 hover:bg-[#F3F4F6] cursor-pointer outline-none flex items-center gap-1.5"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            {t('workspace.duplicate')}
                          </DropdownMenu.Item>
                          {doc.myRole === 'owner' && (
                            <DropdownMenu.Item
                              onSelect={async () => {
                                await api.trashDocument(doc.id);
                                setDocs((p) => p.filter((d) => d.id !== doc.id));
                                showNotice(t('workspace.trashed'));
                              }}
                              className="px-3 py-1.5 text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer outline-none flex items-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {t('workspace.moveToTrash')}
                            </DropdownMenu.Item>
                          )}
                        </DropdownMenu.Content>
                      </DropdownMenu.Portal>
                    </DropdownMenu.Root>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {notice && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-[#1F2937] text-white text-[12.5px] shadow-md z-50">
          {notice}
        </div>
      )}

      <AiSketchImportModal
        open={aiSketchOpen}
        onOpenChange={setAiSketchOpen}
        mode="workspace"
        workspaceType={workspace.type}
        workspaceId={workspace.type === 'organization' ? workspace.id : undefined}
        onApply={async ({ title, nodes, edges, diagramType }) => {
          const res = await api.createDocument({
            title,
            workspaceType: workspace.type,
            workspaceId:
              workspace.type === 'organization' ? workspace.id : undefined,
            diagramType,
            initialDiagram: { nodes, edges },
          });
          navigate(canvasPath(res.id));
        }}
      />
      <CreateDiagramDialog
        open={createOpen}
        creating={creating}
        onOpenChange={setCreateOpen}
        onConfirm={(diagramType) => void handleCreate('blank', diagramType)}
      />
    </div>
  );
}
