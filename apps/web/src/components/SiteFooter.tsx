import React from 'react';
import { useTranslation } from 'react-i18next';
import { docsPathForSlug, withSiteLocale, type AppLocale } from '@looma/shared';
import { Link } from '../lib/router';

export function SiteFooter({ locale }: { locale: AppLocale }) {
  const { t } = useTranslation();

  return (
    <footer className="border-t border-[#E5E7EB] bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-[12.5px] text-[#6B7280] sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>{t('site.footerTagline')}</p>
        <div className="flex flex-wrap items-center gap-4">
          <Link
            to={withSiteLocale(locale, docsPathForSlug('index'))}
            className="hover:text-[#111827]"
          >
            {t('site.navDocs')}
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
    </footer>
  );
}
