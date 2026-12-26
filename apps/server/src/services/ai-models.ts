import { randomUUID } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import {
  maskApiKey,
  MAX_ENABLED_AI_MODELS,
  normalizeAiApiBaseUrl,
  type AiModelDTO,
  type AiModelProvider,
  type AiModelRole,
} from '@looma/shared';
import { decryptSecret, encryptSecret } from '../auth/secret-box.js';
import { getDb } from '../db/index.js';
import { aiModels, type AiModelRow } from '../db/schema.js';

export class AiModelError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface AiModelSecret {
  id: string;
  name: string;
  provider: AiModelProvider;
  apiBaseUrl: string;
  apiKey: string;
  modelId: string;
  role: 'primary' | 'backup';
}

function asProvider(value: string): AiModelProvider {
  if (
    value === 'gemini' ||
    value === 'deepseek' ||
    value === 'openai' ||
    value === 'custom'
  ) {
    return value;
  }
  return 'custom';
}

function asRole(value: string): AiModelRole {
  if (value === 'primary' || value === 'backup') return value;
  return 'none';
}

function toDto(row: AiModelRow): AiModelDTO {
  let masked = '****';
  try {
    masked = maskApiKey(decryptSecret(row.apiKeyEncrypted));
  } catch {
    masked = '****';
  }
  return {
    id: row.id,
    name: row.name,
    provider: asProvider(row.provider),
    apiBaseUrl: row.apiBaseUrl,
    apiKeyMasked: masked,
    modelId: row.modelId,
    enabled: row.enabled,
    role: asRole(row.role),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function listRows(): Promise<AiModelRow[]> {
  const db = getDb();
  return db.select().from(aiModels).orderBy(desc(aiModels.updatedAt));
}

async function getRow(id: string): Promise<AiModelRow> {
  const db = getDb();
  const rows = await db.select().from(aiModels).where(eq(aiModels.id, id)).limit(1);
  const row = rows[0];
  if (!row) {
    throw new AiModelError(404, 'AI_MODEL_NOT_FOUND', '模型配置不存在');
  }
  return row;
}

async function enabledRows(): Promise<AiModelRow[]> {
  const rows = await listRows();
  return rows.filter((row) => row.enabled);
}

async function rebalanceRoles(): Promise<void> {
  const db = getDb();
  const enabled = (await enabledRows()).sort((a, b) => {
    if (a.role === 'primary' && b.role !== 'primary') return -1;
    if (b.role === 'primary' && a.role !== 'primary') return 1;
    return a.createdAt.getTime() - b.createdAt.getTime();
  });

  const primary = enabled[0] ?? null;
  const backup = enabled[1] ?? null;

  for (const row of await listRows()) {
    let nextRole: AiModelRole = 'none';
    let nextEnabled = false;
    if (primary && row.id === primary.id) {
      nextRole = 'primary';
      nextEnabled = true;
    } else if (backup && row.id === backup.id) {
      nextRole = 'backup';
      nextEnabled = true;
    }
    if (row.role !== nextRole || row.enabled !== nextEnabled) {
      await db
        .update(aiModels)
        .set({ role: nextRole, enabled: nextEnabled })
        .where(eq(aiModels.id, row.id));
    }
  }
}

export async function listAiModels(): Promise<AiModelDTO[]> {
  return (await listRows()).map(toDto);
}

export async function isAiConfigured(): Promise<boolean> {
  const enabled = await enabledRows();
  return enabled.some((row) => {
    try {
      return Boolean(decryptSecret(row.apiKeyEncrypted));
    } catch {
      return false;
    }
  });
}

export async function loadActiveAiModels(): Promise<{
  primary: AiModelSecret | null;
  backup: AiModelSecret | null;
}> {
  await rebalanceRoles();
  const rows = await listRows();
  const toSecret = (row: AiModelRow | undefined): AiModelSecret | null => {
    if (!row || !row.enabled) return null;
    const role = asRole(row.role);
    if (role !== 'primary' && role !== 'backup') return null;
    return {
      id: row.id,
      name: row.name,
      provider: asProvider(row.provider),
      apiBaseUrl: row.apiBaseUrl,
      apiKey: decryptSecret(row.apiKeyEncrypted),
      modelId: row.modelId,
      role,
    };
  };
  return {
    primary: toSecret(rows.find((row) => row.role === 'primary')),
    backup: toSecret(rows.find((row) => row.role === 'backup')),
  };
}

export async function createAiModel(input: {
  name: string;
  provider: AiModelProvider;
  apiBaseUrl: string;
  modelId: string;
  apiKey?: string;
}): Promise<AiModelDTO> {
  const apiKey = input.apiKey?.trim() ?? '';
  if (!apiKey) {
    throw new AiModelError(400, 'AI_MODEL_KEY_REQUIRED', '请填写 API Key');
  }
  const apiBaseUrl = normalizeAiApiBaseUrl(input.apiBaseUrl);
  if (!/^https?:\/\//i.test(apiBaseUrl)) {
    throw new AiModelError(400, 'AI_MODEL_URL_INVALID', '接口地址必须以 http:// 或 https:// 开头');
  }

  const db = getDb();
  const id = randomUUID();
  await db.insert(aiModels).values({
    id,
    name: input.name.trim(),
    provider: input.provider,
    apiBaseUrl,
    apiKeyEncrypted: encryptSecret(apiKey),
    modelId: input.modelId.trim(),
    enabled: false,
    role: 'none',
  });
  return toDto(await getRow(id));
}

export async function updateAiModel(
  id: string,
  input: {
    name?: string;
    provider?: AiModelProvider;
    apiBaseUrl?: string;
    modelId?: string;
    apiKey?: string;
  },
): Promise<AiModelDTO> {
  const row = await getRow(id);
  const patch: Partial<typeof aiModels.$inferInsert> = {};
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.provider !== undefined) patch.provider = input.provider;
  if (input.modelId !== undefined) patch.modelId = input.modelId.trim();
  if (input.apiBaseUrl !== undefined) {
    const apiBaseUrl = normalizeAiApiBaseUrl(input.apiBaseUrl);
    if (!/^https?:\/\//i.test(apiBaseUrl)) {
      throw new AiModelError(400, 'AI_MODEL_URL_INVALID', '接口地址必须以 http:// 或 https:// 开头');
    }
    patch.apiBaseUrl = apiBaseUrl;
  }
  if (input.apiKey !== undefined && input.apiKey.trim()) {
    patch.apiKeyEncrypted = encryptSecret(input.apiKey.trim());
  }
  if (Object.keys(patch).length > 0) {
    await getDb().update(aiModels).set(patch).where(eq(aiModels.id, row.id));
  }
  return toDto(await getRow(id));
}

export async function deleteAiModel(id: string): Promise<void> {
  await getRow(id);
  await getDb().delete(aiModels).where(eq(aiModels.id, id));
  await rebalanceRoles();
}

export async function enableAiModel(id: string): Promise<AiModelDTO> {
  const row = await getRow(id);
  if (row.enabled) return toDto(row);
  const enabled = await enabledRows();
  if (enabled.length >= MAX_ENABLED_AI_MODELS) {
    throw new AiModelError(
      409,
      'AI_MODEL_LIMIT',
      '同时最多只能启用两个模型，一个主要、一个备用',
    );
  }
  const role: AiModelRole = enabled.length === 0 ? 'primary' : 'backup';
  await getDb()
    .update(aiModels)
    .set({ enabled: true, role })
    .where(eq(aiModels.id, id));
  await rebalanceRoles();
  return toDto(await getRow(id));
}

export async function disableAiModel(id: string): Promise<AiModelDTO> {
  await getRow(id);
  await getDb()
    .update(aiModels)
    .set({ enabled: false, role: 'none' })
    .where(eq(aiModels.id, id));
  await rebalanceRoles();
  return toDto(await getRow(id));
}

export async function setPrimaryAiModel(id: string): Promise<AiModelDTO> {
  const row = await getRow(id);
  if (!row.enabled) {
    throw new AiModelError(400, 'AI_MODEL_NOT_ENABLED', '请先启用该模型，再设为主要');
  }
  const db = getDb();
  const enabled = await enabledRows();
  for (const item of enabled) {
    const nextRole: AiModelRole = item.id === id ? 'primary' : 'backup';
    await db.update(aiModels).set({ role: nextRole }).where(eq(aiModels.id, item.id));
  }
  await rebalanceRoles();
  return toDto(await getRow(id));
}
