import { SETTINGS_PATH } from './site-path.js';

export const AI_MODEL_PROVIDERS = [
  'gemini',
  'deepseek',
  'openai',
  'custom',
] as const;

export type AiModelProvider = (typeof AI_MODEL_PROVIDERS)[number];

export const AI_MODEL_ROLES = ['primary', 'backup', 'none'] as const;
export type AiModelRole = (typeof AI_MODEL_ROLES)[number];

export const MAX_ENABLED_AI_MODELS = 2;

export interface AiModelPreset {
  provider: AiModelProvider;
  defaultBaseUrl: string;
  defaultModelId: string;
}

export const AI_MODEL_PRESETS: Record<AiModelProvider, AiModelPreset> = {
  gemini: {
    provider: 'gemini',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModelId: 'gemini-3.8-flash',
  },
  deepseek: {
    provider: 'deepseek',
    defaultBaseUrl: 'https://api.deepseek.com',
    defaultModelId: 'deepseek-flash',
  },
  openai: {
    provider: 'openai',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModelId: 'gpt-4.1',
  },
  custom: {
    provider: 'custom',
    defaultBaseUrl: '',
    defaultModelId: '',
  },
};

export interface AiModelDTO {
  id: string;
  name: string;
  provider: AiModelProvider;
  apiBaseUrl: string;
  apiKeyMasked: string;
  modelId: string;
  enabled: boolean;
  role: AiModelRole;
  createdAt: string;
  updatedAt: string;
}

export interface AiStatusDTO {
  configured: boolean;
}

export const SETTINGS_SECTIONS = [
  {
    id: 'models',
    path: '/settings/models',
    ready: true,
  },
  {
    id: 'general',
    path: '/settings/general',
    ready: false,
  },
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]['id'];

export function settingsSectionFromPath(
  pathname: string,
): (typeof SETTINGS_SECTIONS)[number] | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === SETTINGS_PATH) return SETTINGS_SECTIONS[0];
  return SETTINGS_SECTIONS.find((section) => section.path === clean) ?? null;
}

export function isSettingsPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean === SETTINGS_PATH || clean.startsWith(`${SETTINGS_PATH}/`);
}

export function normalizeAiApiBaseUrl(raw: string): string {
  let value = raw.trim().replace(/\/+$/, '');
  if (value.toLowerCase().endsWith('/chat/completions')) {
    value = value.slice(0, -'/chat/completions'.length).replace(/\/+$/, '');
  }
  return value;
}

export function maskApiKey(apiKey: string): string {
  const value = apiKey.trim();
  if (!value) return '';
  if (value.length <= 8) return `${value.slice(0, 1)}****`;
  return `${value.slice(0, 3)}****${value.slice(-4)}`;
}
