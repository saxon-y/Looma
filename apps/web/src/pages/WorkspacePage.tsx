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
  Sparkles,
  Trash2,
} from 'lucide-react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import type { DocumentSummaryDTO } from '@looma/shared';
import { AiSketchImportModal } from '../components/AiSketchImportModal';
import { GuestNicknameModal } from '../components/GuestNicknameModal';
import { api } from '../lib/api';
import { navigate } from '../lib/router';
import { useAuthStore } from '../stores/useAuthStore';

type TabKey = 'all' | 'mine' | 'shared' | 'trash';

const TABS: Array<{ id: TabKey; label: string }> = [
  { id: 'all', label: '全部文档' },
  { id: 'mine', label: '我创建的' },
  { id: 'shared', label: '与我共享' },
  { id: 'trash', label: '回收站' },
];

export function WorkspacePage() {
  const actor = useAuthStore((s) => s.actor);
  const authLoading = useAuthStore((s) => s.loading);
  const oauthConfigured = useAuthStore((s) => s.oauthConfigured);
  const logout = useAuthStore((s) => s.logout);

  const [tab, setTab] = useState<TabKey>('all');
  const [query, setQuery] = useState('');
  const [docs, setDocs] = useState<DocumentSummaryDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [aiSketchOpen, setAiSketchOpen] = useState(false);
  const [pendingTemplate, setPendingTemplate] = useState<
    'blank' | 'registration-demo' | 'ai-sketch' | null
  >(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2400);
  };

  const fetchDocs = useCallback(async () => {
    if (!actor) {
      setDocs([]);
      return;
    }
    setLoading(true);
    try {
      const list = await api.listDocuments(tab, query.trim() || undefined);
      setDocs(list);
    } finally {
      setLoading(false);
    }
  }, [actor, tab, query]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchDocs();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchDocs]);

  const handleCreate = async (template: 'blank' | 'registration-demo') => {
    if (!useAuthStore.getState().actor) {
      setPendingTemplate(template);
      setGuestModalOpen(true);
      return;
    }
    setCreating(true);
    try {
      const res = await api.createDocument({
        title:
          template === 'registration-demo' ? '用户注册与验证流程' : '未命名流程图',
        template,
      });
      navigate(`/doc/${res.id}`);
    } finally {
      setCreating(false);
    }
  };

  const handleOpenAiSketch = () => {
    if (!useAuthStore.getState().actor) {
      setPendingTemplate('ai-sketch');
      setGuestModalOpen(true);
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
    showNotice('文档已重命名');
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#1F2937] flex flex-col">
      {/* Top Minimalist Header */}
      <header className="h-[58px] bg-white border-b border-[#E5E7EB] px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
        <div className="flex items-center gap-2.5">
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
              极简实时协同流程图
            </span>
          </div>
        </div>

        <div className="flex-1 max-w-md relative">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索流程图标题…"
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] focus:bg-white focus:border-[#2563EB] text-[13px] outline-none transition"
          />
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {authLoading ? (
            <span className="text-[12px] text-[#9CA3AF]">加载中…</span>
          ) : actor ? (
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
                {actor.type === 'guest' && (
                  <span className="text-[10.5px] text-[#9CA3AF]">访客</span>
                )}
              </div>
              <button
                type="button"
                title="退出当前身份"
                onClick={() => void logout()}
                className="h-8 px-2 rounded-md text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] flex items-center gap-1 text-[12px]"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {oauthConfigured && (
                <a
                  href="/api/oauth/login?returnTo=/"
                  className="h-8 px-3 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[12.5px] font-medium text-[#374151] flex items-center"
                >
                  Manus 登录
                </a>
              )}
              <button
                type="button"
                onClick={() => setGuestModalOpen(true)}
                className="h-8 px-3 rounded-md bg-[#1F2937] hover:bg-[#111827] text-white text-[12.5px] font-medium"
              >
                输入昵称进入
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8">
        {/* Action Hero Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E5E7EB]">
          <div>
            <h1 className="text-[20px] font-semibold text-[#111827]">
              流程图工作台
            </h1>
            <p className="text-[13px] text-[#6B7280] mt-1">
              白纸黑线的克制画风，支持多人实时协同绘制、节点评论评审与高清矢量导出。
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
              识图建图
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={() => void handleCreate('registration-demo')}
              className="h-9 px-3.5 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[13px] font-medium text-[#374151] flex items-center gap-1.5 transition"
            >
              <Sparkles className="w-4 h-4 text-[#2563EB]" />
              从示例模板创建
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={() => void handleCreate('blank')}
              className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium flex items-center gap-1.5 transition shadow-xs"
            >
              <Plus className="w-4 h-4" />
              新建空白流程图
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1 mt-5 mb-6">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition ${
                tab === item.id
                  ? 'bg-[#1F2937] text-white'
                  : 'text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Document Grid */}
        {!actor ? (
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-12 text-center">
            <div className="w-12 h-12 rounded-xl bg-[#F3F4F6] text-[#4B5563] mx-auto flex items-center justify-center mb-3">
              <FilePlus2 className="w-6 h-6" />
            </div>
            <h2 className="text-[15px] font-semibold text-[#111827]">
              设置一个昵称，即可创建并管理你的协同流程图
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-1.5 max-w-md mx-auto">
              无需繁琐注册，输入昵称即可新建画布并生成分享链接，邀请同伴实时协作与评论。
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleCreate('registration-demo')}
                className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium"
              >
                立即体验示例流程图
              </button>
              <button
                type="button"
                onClick={() => setGuestModalOpen(true)}
                className="h-9 px-4 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[13px] text-[#374151]"
              >
                仅设置昵称
              </button>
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
                ? '回收站为空'
                : query
                  ? '没有匹配该关键字的流程图'
                  : '还没有流程图，点击上方按钮新建第一张图吧'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {docs.map((doc) => (
              <div
                key={doc.id}
                className="group bg-white border border-[#E5E7EB] hover:border-[#CBD5E1] rounded-xl overflow-hidden transition flex flex-col"
              >
                {/* SVG Thumbnail Preview */}
                <button
                  type="button"
                  disabled={tab === 'trash'}
                  onClick={() => navigate(`/doc/${doc.id}`)}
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
                    <span className="text-[12px] text-[#9CA3AF]">空白画布</span>
                  )}
                </button>

                {/* Card Footer */}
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
                        onClick={() => tab !== 'trash' && navigate(`/doc/${doc.id}`)}
                        className="text-left text-[13.5px] font-medium text-[#111827] hover:text-[#2563EB] truncate block w-full"
                      >
                        {doc.title}
                      </button>
                    )}
                    <div className="mt-1 flex items-center gap-2 text-[11.5px] text-[#9CA3AF]">
                      <span>
                        {new Date(doc.updatedAt).toLocaleString('zh-CN', {
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span>·</span>
                      <span>
                        {doc.myRole === 'owner'
                          ? '所有者'
                          : doc.myRole === 'editor'
                            ? '可编辑'
                            : doc.myRole === 'commenter'
                              ? '可评论'
                              : '仅查看'}
                      </span>
                    </div>
                  </div>

                  {tab === 'trash' ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="恢复文档"
                        onClick={async () => {
                          await api.restoreDocument(doc.id);
                          setDocs((p) => p.filter((d) => d.id !== doc.id));
                          showNotice('已从回收站恢复');
                        }}
                        className="p-1.5 rounded text-[#4B5563] hover:text-[#2563EB] hover:bg-[#EFF6FF]"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        title="彻底删除"
                        onClick={async () => {
                          await api.permanentDeleteDocument(doc.id);
                          setDocs((p) => p.filter((d) => d.id !== doc.id));
                          showNotice('已永久删除文档');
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
                            重命名
                          </DropdownMenu.Item>
                          <DropdownMenu.Item
                            onSelect={async () => {
                              const copy = await api.duplicateDocument(doc.id);
                              showNotice('已创建文档副本');
                              navigate(`/doc/${copy.id}`);
                            }}
                            className="px-3 py-1.5 hover:bg-[#F3F4F6] cursor-pointer outline-none flex items-center gap-1.5"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            创建副本
                          </DropdownMenu.Item>
                          {doc.myRole === 'owner' && (
                            <DropdownMenu.Item
                              onSelect={async () => {
                                await api.trashDocument(doc.id);
                                setDocs((p) => p.filter((d) => d.id !== doc.id));
                                showNotice('已移入回收站');
                              }}
                              className="px-3 py-1.5 text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer outline-none flex items-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              移入回收站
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

      <GuestNicknameModal
        open={guestModalOpen}
        onOpenChange={(v) => {
          setGuestModalOpen(v);
          if (!v) setPendingTemplate(null);
        }}
        onCompleted={() => {
          if (pendingTemplate) {
            const tpl = pendingTemplate;
            setPendingTemplate(null);
            if (tpl === 'ai-sketch') {
              setTimeout(() => setAiSketchOpen(true), 80);
            } else {
              setTimeout(() => void handleCreate(tpl), 80);
            }
          }
        }}
      />

      <AiSketchImportModal
        open={aiSketchOpen}
        onOpenChange={setAiSketchOpen}
        mode="workspace"
        onApply={async ({ title, nodes, edges }) => {
          const res = await api.createDocument({
            title,
            initialDiagram: { nodes, edges },
          });
          navigate(`/doc/${res.id}`);
        }}
      />
    </div>
  );
}
