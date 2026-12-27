import React, { useEffect, useState } from 'react';
import { Building2, Check, ChevronsUpDown, Plus } from 'lucide-react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useTranslation } from 'react-i18next';
import {
  WORKSPACE_PATH,
  orgWorkspacePath,
  organizationPath,
  type WorkspaceSummaryDTO,
} from '@looma/shared';
import { api } from '../lib/api';
import { navigate } from '../lib/router';

export function WorkspaceSwitcher({
  orgId,
}: {
  orgId?: string | null;
}) {
  const { t } = useTranslation();
  const [workspaces, setWorkspaces] = useState<WorkspaceSummaryDTO[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    try {
      const res = await api.listWorkspaces();
      setWorkspaces(res.workspaces);
    } catch {
      setWorkspaces([]);
    }
  };

  useEffect(() => {
    void refresh();
  }, [orgId]);

  const current =
    workspaces.find((item) =>
      orgId ? item.type === 'organization' && item.id === orgId : item.type === 'personal',
    ) ?? workspaces[0];

  const handleCreate = async () => {
    const clean = name.trim();
    if (!clean) return;
    setCreating(true);
    setError(null);
    try {
      const org = await api.createOrganization({ name: clean });
      setName('');
      await refresh();
      navigate(orgWorkspacePath(org.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('org.createFailed'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="flex h-8 max-w-[180px] items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2 text-[12.5px] text-[#374151] hover:bg-[#F9FAFB]"
        >
          <Building2 className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" />
          <span className="truncate">
            {current?.type === 'organization'
              ? current.name
              : t('org.personalSpace')}
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className="z-50 w-64 rounded-lg border border-[#E5E7EB] bg-white p-1.5 shadow-md"
        >
          {workspaces.map((item) => {
            const active =
              item.type === 'personal' ? !orgId : item.id === orgId;
            return (
              <DropdownMenu.Item
                key={`${item.type}:${item.id}`}
                onSelect={() =>
                  navigate(
                    item.type === 'organization'
                      ? orgWorkspacePath(item.id)
                      : WORKSPACE_PATH,
                  )
                }
                className="flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-[12.5px] text-[#1F2937] outline-none hover:bg-[#F3F4F6]"
              >
                <span className="truncate">
                  {item.type === 'personal' ? t('org.personalSpace') : item.name}
                </span>
                {active && <Check className="h-3.5 w-3.5 text-[#2563EB]" />}
              </DropdownMenu.Item>
            );
          })}
          {orgId && (
            <DropdownMenu.Item
              onSelect={() => navigate(organizationPath(orgId))}
              className="mt-1 cursor-pointer rounded-md px-2 py-1.5 text-[12.5px] text-[#374151] outline-none hover:bg-[#F3F4F6]"
            >
              {t('org.manage')}
            </DropdownMenu.Item>
          )}
          <div className="mt-1 border-t border-[#F3F4F6] px-2 py-2">
            <p className="mb-1.5 text-[11px] text-[#9CA3AF]">{t('org.create')}</p>
            <div className="flex items-center gap-1.5">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleCreate();
                  }
                }}
                placeholder={t('org.namePlaceholder')}
                className="h-8 min-w-0 flex-1 rounded-md border border-[#E5E7EB] px-2 text-[12px] outline-none focus:border-[#2563EB]"
              />
              <button
                type="button"
                disabled={creating || !name.trim()}
                onClick={() => void handleCreate()}
                className="flex h-8 w-8 items-center justify-center rounded-md bg-[#2563EB] text-white disabled:opacity-50"
                title={t('org.create')}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            {error && <p className="mt-1 text-[11px] text-[#DC2626]">{error}</p>}
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
