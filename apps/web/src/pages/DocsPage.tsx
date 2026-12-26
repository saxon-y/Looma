import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  docsPathForSlug,
  withSiteLocale,
  type AppLocale,
} from '@looma/shared';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { DOC_NAV_KEYS, DOC_SLUGS, isDocSlug } from '../docs/catalog';
import { loadDoc, rewriteDocHref } from '../docs/load';
import { renderMarkdown } from '../docs/markdown';
import { Link } from '../lib/router';

export function DocsPage({
  locale,
  slug,
}: {
  locale: AppLocale;
  slug: string;
}) {
  const { t } = useTranslation();
  const doc = isDocSlug(slug) ? loadDoc(locale, slug) : null;
  const html = useMemo(() => {
    if (!doc) return '';
    return renderMarkdown(doc.markdown, {
      rewriteHref: (href) => rewriteDocHref(locale, href),
    });
  }, [doc, locale]);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA] text-[#1F2937]">
      <SiteHeader locale={locale} current="docs" />
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row">
        <aside className="lg:w-56 lg:shrink-0">
          <p className="mb-3 text-[12px] font-medium uppercase tracking-[0.14em] text-[#9CA3AF]">
            {t('docs.sidebarTitle')}
          </p>
          <nav className="flex flex-col gap-0.5">
            {DOC_SLUGS.map((item) => {
              const active = item === slug;
              return (
                <Link
                  key={item}
                  to={withSiteLocale(locale, docsPathForSlug(item))}
                  className={`rounded-md px-2.5 py-1.5 text-[13px] ${
                    active
                      ? 'bg-[#EFF6FF] font-medium text-[#1D4ED8]'
                      : 'text-[#4B5563] hover:bg-white hover:text-[#111827]'
                  }`}
                >
                  {t(DOC_NAV_KEYS[item])}
                </Link>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 rounded-xl border border-[#E5E7EB] bg-white px-6 py-7 sm:px-8">
          {!doc ? (
            <div>
              <h1 className="text-[22px] font-semibold text-[#111827]">
                {t('docs.missingTitle')}
              </h1>
              <p className="mt-2 text-[13.5px] text-[#6B7280]">
                {t('docs.missingBody')}
              </p>
              <Link
                to={withSiteLocale(locale, docsPathForSlug('index'))}
                className="mt-4 inline-flex text-[13px] font-medium text-[#2563EB] hover:underline"
              >
                {t('docs.backToIndex')}
              </Link>
            </div>
          ) : (
            <>
              {doc.fallback ? (
                <p className="mb-4 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12.5px] text-[#92400E]">
                  {t('docs.fallbackNotice')}
                </p>
              ) : null}
              <article
                className="looma-docs"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            </>
          )}
        </main>
      </div>
      <SiteFooter locale={locale} />
    </div>
  );
}
