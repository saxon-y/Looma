import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  docsPathForSlug,
  withSiteLocale,
  type AppLocale,
} from '@looma/shared';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import {
  adjacentDocSlugs,
  DOC_NAV_GROUPS,
  DOC_NAV_KEYS,
  isDocSlug,
  type DocSlug,
} from '../docs/catalog';
import { loadDoc, rewriteDocHref } from '../docs/load';
import { extractDocHeadings, renderMarkdown } from '../docs/markdown';
import { Link } from '../lib/router';

export function DocsPage({
  locale,
  slug,
}: {
  locale: AppLocale;
  slug: string;
}) {
  const { t } = useTranslation();
  const [navOpen, setNavOpen] = useState(false);
  const doc = isDocSlug(slug) ? loadDoc(locale, slug) : null;
  const currentSlug = isDocSlug(slug) ? slug : null;
  const html = useMemo(() => {
    if (!doc) return '';
    return renderMarkdown(doc.markdown, {
      rewriteHref: (href) => rewriteDocHref(locale, href),
    });
  }, [doc, locale]);
  const headings = useMemo(
    () => (doc ? extractDocHeadings(doc.markdown) : []),
    [doc],
  );
  const neighbors = currentSlug ? adjacentDocSlugs(currentSlug) : { prev: null, next: null };

  useEffect(() => {
    setNavOpen(false);
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) {
      window.scrollTo(0, 0);
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(hash)?.scrollIntoView({ block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [slug, html]);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA] text-[#1F2937]">
      <SiteHeader locale={locale} current="docs" />
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row">
        <aside className="lg:sticky lg:top-[74px] lg:h-[calc(100vh-98px)] lg:w-56 lg:shrink-0 lg:overflow-y-auto">
          <button
            type="button"
            className="mb-3 flex h-9 w-full items-center justify-between rounded-md border border-[#E5E7EB] bg-white px-3 text-[13px] text-[#374151] lg:hidden"
            onClick={() => setNavOpen((open) => !open)}
          >
            <span>{t('docs.mobileNav')}</span>
            <span className="text-[#9CA3AF]">{navOpen ? '−' : '+'}</span>
          </button>
          <nav className={`${navOpen ? 'block' : 'hidden'} lg:block`}>
            {DOC_NAV_GROUPS.map((group) => (
              <div key={group.id} className="mb-5">
                <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#9CA3AF]">
                  {t(group.labelKey)}
                </p>
                <div className="flex flex-col gap-0.5">
                  {group.slugs.map((item) => {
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
                </div>
              </div>
            ))}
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
              <DocPager locale={locale} prev={neighbors.prev} next={neighbors.next} />
            </>
          )}
        </main>

        {headings.length > 0 ? (
          <aside className="hidden xl:sticky xl:top-[74px] xl:block xl:h-[calc(100vh-98px)] xl:w-44 xl:shrink-0 xl:overflow-y-auto">
            <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-[#9CA3AF]">
              {t('docs.onThisPage')}
            </p>
            <nav className="flex flex-col gap-1.5">
              {headings.map((heading) => (
                <a
                  key={`${heading.level}-${heading.id}`}
                  href={`#${heading.id}`}
                  className={`text-[12.5px] leading-5 text-[#6B7280] hover:text-[#111827] ${
                    heading.level === 3 ? 'pl-3' : ''
                  }`}
                >
                  {heading.text}
                </a>
              ))}
            </nav>
          </aside>
        ) : null}
      </div>
      <SiteFooter locale={locale} />
    </div>
  );
}

function DocPager({
  locale,
  prev,
  next,
}: {
  locale: AppLocale;
  prev: DocSlug | null;
  next: DocSlug | null;
}) {
  const { t } = useTranslation();
  if (!prev && !next) return null;
  return (
    <div className="mt-10 flex flex-col gap-3 border-t border-[#E5E7EB] pt-5 sm:flex-row sm:justify-between">
      {prev ? (
        <Link
          to={withSiteLocale(locale, docsPathForSlug(prev))}
          className="text-[13px] text-[#4B5563] hover:text-[#111827]"
        >
          <span className="block text-[11px] uppercase tracking-[0.12em] text-[#9CA3AF]">
            {t('docs.prev')}
          </span>
          {t(DOC_NAV_KEYS[prev])}
        </Link>
      ) : (
        <span />
      )}
      {next ? (
        <Link
          to={withSiteLocale(locale, docsPathForSlug(next))}
          className="text-[13px] text-[#4B5563] hover:text-[#111827] sm:text-right"
        >
          <span className="block text-[11px] uppercase tracking-[0.12em] text-[#9CA3AF]">
            {t('docs.next')}
          </span>
          {t(DOC_NAV_KEYS[next])}
        </Link>
      ) : null}
    </div>
  );
}
