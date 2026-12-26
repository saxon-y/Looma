import {
  DEFAULT_LOCALE,
  docsPathForSlug,
  withSiteLocale,
  type AppLocale,
} from '@looma/shared';
import { isDocSlug, type DocSlug } from './catalog';

const modules = import.meta.glob('../../../../docs/*/*.md', {
  query: '?raw',
  eager: true,
  import: 'default',
}) as Record<string, string>;

export interface LoadedDoc {
  slug: DocSlug;
  locale: AppLocale;
  sourceLocale: AppLocale;
  markdown: string;
  fallback: boolean;
}

export function loadDoc(locale: AppLocale, slug: string): LoadedDoc | null {
  if (!isDocSlug(slug)) return null;
  const exact = readDoc(locale, slug);
  if (exact) {
    return {
      slug,
      locale,
      sourceLocale: locale,
      markdown: exact,
      fallback: false,
    };
  }
  const fallback = readDoc(DEFAULT_LOCALE, slug);
  if (!fallback) return null;
  return {
    slug,
    locale,
    sourceLocale: DEFAULT_LOCALE,
    markdown: fallback,
    fallback: locale !== DEFAULT_LOCALE,
  };
}

export function rewriteDocHref(locale: AppLocale, href: string): string {
  if (
    href.startsWith('http://') ||
    href.startsWith('https://') ||
    href.startsWith('mailto:') ||
    href.startsWith('#')
  ) {
    return href;
  }

  const [pathPart, hash] = href.split('#');
  const cleaned = pathPart.replace(/^\.\//, '');
  const slug = cleaned
    .replace(/\.md$/i, '')
    .replace(/^docs\//, '')
    .replace(/^\//, '');

  if (!slug || slug === 'index') {
    return `${withSiteLocale(locale, docsPathForSlug('index'))}${hash ? `#${hash}` : ''}`;
  }
  if (isDocSlug(slug)) {
    return `${withSiteLocale(locale, docsPathForSlug(slug))}${hash ? `#${hash}` : ''}`;
  }
  if (cleaned.startsWith('/')) {
    return `${cleaned}${hash ? `#${hash}` : ''}`;
  }
  return href;
}

function readDoc(locale: AppLocale, slug: DocSlug): string | null {
  const suffix = `/docs/${locale}/${slug}.md`;
  const entry = Object.entries(modules).find(([key]) => key.endsWith(suffix));
  return entry?.[1] ?? null;
}
