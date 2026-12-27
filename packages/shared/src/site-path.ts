import {
  DEFAULT_LOCALE,
  isAppLocale,
  type AppLocale,
} from './locale-registry.js';

export const WORKSPACE_PATH = '/app';
export const ORG_WORKSPACE_PATH_PREFIX = '/app/o';
export const ORGANIZATION_PATH_PREFIX = '/orgs';
export const INVITE_PATH_PREFIX = '/invites';
export const DOCS_PATH = '/docs';
export const CANVAS_PATH_PREFIX = '/canvas';
export const SETTINGS_PATH = '/settings';

const PREFIX_TO_LOCALE: Record<string, AppLocale> = {
  en: 'en',
  ja: 'ja',
  fr: 'fr',
  'zh-cn': 'zh-CN',
};

export interface ParsedSitePath {
  locale: AppLocale | null;
  explicitDefaultLocale: boolean;
  pathname: string;
}

export function siteLocalePrefix(locale: AppLocale): string {
  return locale === DEFAULT_LOCALE ? '' : locale;
}

export function withSiteLocale(locale: AppLocale, path: string): string {
  const normalized = normalizePath(path);
  const prefix = siteLocalePrefix(locale);
  if (!prefix) return normalized;
  if (normalized === '/') return `/${prefix}`;
  return `/${prefix}${normalized}`;
}

export function parseSitePath(pathname: string): ParsedSitePath {
  const clean = normalizePath(pathname);
  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 0) {
    return { locale: null, explicitDefaultLocale: false, pathname: '/' };
  }

  const mapped = PREFIX_TO_LOCALE[parts[0].toLowerCase()];
  if (!mapped || !isAppLocale(mapped)) {
    return { locale: null, explicitDefaultLocale: false, pathname: clean };
  }

  const rest = normalizePath(`/${parts.slice(1).join('/')}`);
  return {
    locale: mapped,
    explicitDefaultLocale: mapped === DEFAULT_LOCALE,
    pathname: rest,
  };
}

export function isProductPath(pathname: string): boolean {
  return (
    pathname === WORKSPACE_PATH ||
    pathname.startsWith(`${ORG_WORKSPACE_PATH_PREFIX}/`) ||
    pathname.startsWith(`${ORGANIZATION_PATH_PREFIX}/`) ||
    pathname.startsWith(`${INVITE_PATH_PREFIX}/`) ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === SETTINGS_PATH ||
    pathname.startsWith(`${SETTINGS_PATH}/`) ||
    pathname.startsWith(`${CANVAS_PATH_PREFIX}/`) ||
    pathname.startsWith('/doc/')
  );
}

export function orgWorkspacePath(orgId: string): string {
  return `${ORG_WORKSPACE_PATH_PREFIX}/${encodeURIComponent(orgId)}`;
}

export function orgWorkspaceIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/app\/o\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function organizationPath(orgId: string): string {
  return `${ORGANIZATION_PATH_PREFIX}/${encodeURIComponent(orgId)}`;
}

export function organizationIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/orgs\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function invitePath(token: string): string {
  return `${INVITE_PATH_PREFIX}/${encodeURIComponent(token)}`;
}

export function inviteTokenFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/invites\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function canvasPath(docId: string): string {
  return `${CANVAS_PATH_PREFIX}/${encodeURIComponent(docId)}`;
}

export function canvasDocIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/(?:canvas|doc)\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function isDocsPath(pathname: string): boolean {
  return pathname === DOCS_PATH || pathname.startsWith(`${DOCS_PATH}/`);
}

export function docsSlugFromPath(pathname: string): string | null {
  if (pathname === DOCS_PATH) return 'index';
  if (!pathname.startsWith(`${DOCS_PATH}/`)) return null;
  const slug = pathname.slice(DOCS_PATH.length + 1).replace(/\/+$/, '');
  return slug || 'index';
}

export function docsPathForSlug(slug: string): string {
  return slug === 'index' ? DOCS_PATH : `${DOCS_PATH}/${slug}`;
}

function normalizePath(path: string): string {
  const trimmed = path.trim() || '/';
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (withSlash === '/') return '/';
  return withSlash.replace(/\/+$/, '') || '/';
}
