import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  WORKSPACE_PATH,
  docsPathForSlug,
  withSiteLocale,
  type AppLocale,
} from '@looma/shared';
import { LanguageSwitcher } from './LanguageSwitcher';
import { Link } from '../lib/router';
import { useAuthStore } from '../stores/useAuthStore';

export function SiteHeader({
  locale,
  current,
}: {
  locale: AppLocale;
  current: 'home' | 'docs';
}) {
  const { t } = useTranslation();
  const actor = useAuthStore((s) => s.actor);
  const registered = actor?.type === 'user';
  const homePath = withSiteLocale(locale, '/');
  const docsPath = withSiteLocale(locale, docsPathForSlug('index'));

  return (
    <header className="sticky top-0 z-20 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex min-h-[58px] max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2 sm:px-6">
        <Link to={homePath} className="flex shrink-0 items-center gap-2.5">
          <img
            src="/logo.png"
            alt="Looma"
            className="h-7 w-7 rounded-md object-contain"
          />
          <span className="text-[16px] font-semibold tracking-tight text-[#111827]">
            Looma
          </span>
        </Link>

        <nav className="order-3 flex w-full items-center gap-4 text-[13px] sm:order-none sm:w-auto">
          <Link
            to={homePath}
            className={`border-b-2 py-1.5 ${
              current === 'home'
                ? 'border-[#2563EB] text-[#111827]'
                : 'border-transparent text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            {t('site.navHome')}
          </Link>
          <Link
            to={docsPath}
            className={`border-b-2 py-1.5 ${
              current === 'docs'
                ? 'border-[#2563EB] text-[#111827]'
                : 'border-transparent text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            {t('site.navDocs')}
          </Link>
          <a
            href="https://github.com/saxon-y/Looma"
            target="_blank"
            rel="noreferrer"
            className="border-b-2 border-transparent py-1.5 text-[#6B7280] hover:text-[#111827]"
          >
            GitHub
          </a>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <LanguageSwitcher syncSitePath />
          {registered ? (
            <Link
              to={WORKSPACE_PATH}
              className="flex h-8 items-center rounded-md bg-[#1F2937] px-3 text-[12.5px] font-medium text-white hover:bg-[#111827]"
            >
              {t('site.openWorkspace')}
            </Link>
          ) : (
            <>
              <Link
                to={`/login?returnTo=${encodeURIComponent(WORKSPACE_PATH)}`}
                className="flex h-8 items-center rounded-md border border-[#E5E7EB] bg-white px-3 text-[12.5px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
              >
                {t('common.login')}
              </Link>
              <Link
                to="/register"
                className="hidden h-8 items-center rounded-md bg-[#1F2937] px-3 text-[12.5px] font-medium text-white hover:bg-[#111827] sm:flex"
              >
                {t('common.register')}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
