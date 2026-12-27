import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DEFAULT_LOCALE,
  WORKSPACE_PATH,
  isSettingsPath,
  canvasDocIdFromPath,
  canvasPath,
  docsPathForSlug,
  docsSlugFromPath,
  inviteTokenFromPath,
  isDocsPath,
  isProductPath,
  organizationIdFromPath,
  orgWorkspaceIdFromPath,
  parseSitePath,
  withSiteLocale,
  type AppLocale,
} from '@looma/shared';
import { changeLocale, currentLocale } from './i18n';
import { navigate, useLocation } from './lib/router';
import { DocsPage } from './pages/DocsPage';
import { EditorPage } from './pages/EditorPage';
import { LoginPage } from './pages/LoginPage';
import { MarketingPage } from './pages/MarketingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { InviteAcceptPage, OrganizationPage } from './pages/OrganizationPage';
import { SettingsPage } from './pages/SettingsPage';
import { WorkspacePage } from './pages/WorkspacePage';
import { useAuthStore } from './stores/useAuthStore';

export function App() {
  const location = useLocation();
  const { t, i18n } = useTranslation();
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const parsed = parseSitePath(location.pathname);
  const preferredLocale = currentLocale();
  const redirectTo = resolveRedirect(parsed, preferredLocale, location.search);
  const siteLocale = parsed.locale ?? DEFAULT_LOCALE;

  useEffect(() => {
    void fetchMe();
  }, [fetchMe]);

  useEffect(() => {
    if (redirectTo) navigate(redirectTo, true);
  }, [redirectTo]);

  useEffect(() => {
    if (parsed.locale && parsed.locale !== currentLocale()) {
      void changeLocale(parsed.locale);
      return;
    }
    if (redirectTo) return;
    if (isProductPath(parsed.pathname)) return;
    if (siteLocale !== currentLocale()) {
      void changeLocale(siteLocale);
    }
  }, [parsed.locale, parsed.pathname, redirectTo, siteLocale]);

  useEffect(() => {
    const path = parsed.pathname;
    const titleKey = canvasDocIdFromPath(path)
      ? 'app.editorTitle'
      : path === '/login'
        ? 'app.loginTitle'
        : path === '/register'
          ? 'app.registerTitle'
          : path === WORKSPACE_PATH || orgWorkspaceIdFromPath(path)
            ? 'app.workspaceTitle'
            : organizationIdFromPath(path)
              ? 'app.orgTitle'
              : inviteTokenFromPath(path)
                ? 'app.inviteTitle'
                : isSettingsPath(path)
                  ? 'app.settingsTitle'
                  : isDocsPath(path)
                    ? 'app.docsTitle'
                    : path === '/'
                      ? 'app.marketingTitle'
                      : 'app.notFoundTitle';
    document.title = t(titleKey);
  }, [parsed.pathname, i18n.language, t]);

  if (redirectTo) return null;

  const docId = canvasDocIdFromPath(parsed.pathname);
  if (docId) {
    const params = new URLSearchParams(location.search);
    const shareToken = params.get('shareToken');
    return <EditorPage key={docId} docId={docId} shareToken={shareToken} />;
  }

  if (parsed.pathname === '/login') {
    return <LoginPage intent="login" />;
  }
  if (parsed.pathname === '/register') {
    return <LoginPage intent="register" />;
  }
  if (parsed.pathname === WORKSPACE_PATH) {
    return <WorkspacePage />;
  }
  const orgWorkspaceId = orgWorkspaceIdFromPath(parsed.pathname);
  if (orgWorkspaceId) {
    return <WorkspacePage orgId={orgWorkspaceId} />;
  }
  const organizationId = organizationIdFromPath(parsed.pathname);
  if (organizationId) {
    return <OrganizationPage orgId={organizationId} />;
  }
  const inviteToken = inviteTokenFromPath(parsed.pathname);
  if (inviteToken) {
    return <InviteAcceptPage token={inviteToken} />;
  }
  if (isSettingsPath(parsed.pathname)) {
    return <SettingsPage />;
  }
  if (parsed.pathname === '/') {
    return <MarketingPage locale={siteLocale} />;
  }
  if (isDocsPath(parsed.pathname)) {
    return (
      <DocsPage
        locale={siteLocale}
        slug={docsSlugFromPath(parsed.pathname) ?? 'index'}
      />
    );
  }

  return <NotFoundPage locale={siteLocale} />;
}

function resolveRedirect(
  parsed: ReturnType<typeof parseSitePath>,
  preferredLocale: AppLocale,
  search: string,
): string | null {
  if (parsed.explicitDefaultLocale) {
    return `${withSiteLocale(DEFAULT_LOCALE, parsed.pathname)}${search}`;
  }

  if (parsed.pathname.startsWith('/doc/')) {
    const legacyId = canvasDocIdFromPath(parsed.pathname);
    if (legacyId) return `${canvasPath(legacyId)}${search}`;
  }

  if (parsed.locale && isProductPath(parsed.pathname)) {
    return `${parsed.pathname}${search}`;
  }

  if (
    !parsed.locale &&
    preferredLocale !== DEFAULT_LOCALE &&
    (parsed.pathname === '/' || isDocsPath(parsed.pathname))
  ) {
    return `${withSiteLocale(preferredLocale, parsed.pathname)}${search}`;
  }

  if (parsed.pathname === '/docs/') {
    return `${withSiteLocale(parsed.locale ?? DEFAULT_LOCALE, docsPathForSlug('index'))}${search}`;
  }

  return null;
}
