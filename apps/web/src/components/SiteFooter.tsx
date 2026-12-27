import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  WORKSPACE_PATH,
  docsPathForSlug,
  withSiteLocale,
  type AppLocale,
} from '@looma/shared';
import { Link } from '../lib/router';

export function SiteFooter({ locale }: { locale: AppLocale }) {
  const { t } = useTranslation();

  return (
    <footer className="border-t border-[#E5E7EB] bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.2fr_1fr_1fr]">
        <div>
          <p className="text-[14px] font-semibold text-[#111827]">Looma</p>
          <p className="mt-2 max-w-sm text-[12.5px] leading-6 text-[#6B7280]">
            {t('site.footerTagline')}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#9CA3AF]">
            {t('site.footerProduct')}
          </p>
          <div className="mt-3 flex flex-col gap-2 text-[12.5px] text-[#6B7280]">
            <Link to={withSiteLocale(locale, '/')} className="hover:text-[#111827]">
              {t('site.navHome')}
            </Link>
            <Link
              to={withSiteLocale(locale, docsPathForSlug('index'))}
              className="hover:text-[#111827]"
            >
              {t('site.navDocs')}
            </Link>
            <Link to={WORKSPACE_PATH} className="hover:text-[#111827]">
              {t('site.openWorkspace')}
            </Link>
          </div>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#9CA3AF]">
            {t('site.footerDocs')}
          </p>
          <div className="mt-3 flex flex-col gap-2 text-[12.5px] text-[#6B7280]">
            <Link
              to={withSiteLocale(locale, docsPathForSlug('getting-started'))}
              className="hover:text-[#111827]"
            >
              {t('docs.nav.gettingStarted')}
            </Link>
            <Link
              to={withSiteLocale(locale, docsPathForSlug('drawing'))}
              className="hover:text-[#111827]"
            >
              {t('docs.nav.drawing')}
            </Link>
            <Link
              to={withSiteLocale(locale, docsPathForSlug('shortcuts'))}
              className="hover:text-[#111827]"
            >
              {t('docs.nav.shortcuts')}
            </Link>
            <Link
              to={withSiteLocale(locale, docsPathForSlug('self-host'))}
              className="hover:text-[#111827]"
            >
              {t('docs.nav.selfHost')}
            </Link>
            <a
              href="https://github.com/saxon-y/Looma"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#111827]"
            >
              GitHub
            </a>
            <span>MIT</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
