import React from 'react';
import { useTranslation } from 'react-i18next';
import { withSiteLocale, type AppLocale } from '@looma/shared';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { Link } from '../lib/router';

export function NotFoundPage({ locale }: { locale: AppLocale }) {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA] text-[#1F2937]">
      <SiteHeader locale={locale} current="home" />
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-6 py-16">
        <div>
          <h1 className="text-[22px] font-semibold text-[#111827]">
            {t('site.notFoundTitle')}
          </h1>
          <p className="mt-2 text-[13.5px] text-[#6B7280]">
            {t('site.notFoundBody')}
          </p>
          <Link
            to={withSiteLocale(locale, '/')}
            className="mt-5 inline-flex text-[13px] font-medium text-[#2563EB] hover:underline"
          >
            {t('site.backHome')}
          </Link>
        </div>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
