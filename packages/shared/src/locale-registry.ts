export const DEFAULT_LOCALE = 'zh-CN' as const;
export const LOCALE_STORAGE_KEY = 'looma_locale';

export const LOCALE_REGISTRY = [
  {
    id: 'zh-CN',
    nativeName: '中文',
    matchPrefixes: ['zh'],
  },
  {
    id: 'en',
    nativeName: 'English',
    matchPrefixes: ['en'],
  },
  {
    id: 'ja',
    nativeName: '日本語',
    matchPrefixes: ['ja'],
  },
  {
    id: 'fr',
    nativeName: 'Français',
    matchPrefixes: ['fr'],
  },
] as const;

export type AppLocale = (typeof LOCALE_REGISTRY)[number]['id'];

export const SUPPORTED_LOCALES = LOCALE_REGISTRY.map(
  (locale) => locale.id,
) as unknown as readonly AppLocale[];

export function isAppLocale(value: unknown): value is AppLocale {
  return (
    typeof value === 'string' &&
    (SUPPORTED_LOCALES as readonly string[]).includes(value)
  );
}

export function localeNativeName(locale: AppLocale): string {
  return (
    LOCALE_REGISTRY.find((item) => item.id === locale)?.nativeName ?? locale
  );
}

function tagMatchesPrefix(tag: string, prefix: string): boolean {
  return tag === prefix || tag.startsWith(`${prefix}-`);
}

export function resolveLocale(input?: string | null): AppLocale {
  if (!input) return DEFAULT_LOCALE;
  const raw = input.trim();
  if (!raw) return DEFAULT_LOCALE;

  const candidates = raw
    .split(',')
    .map((part) => part.trim().split(';')[0]?.trim().toLowerCase())
    .filter((part): part is string => Boolean(part));

  for (const tag of candidates) {
    const matched = LOCALE_REGISTRY.find((locale) =>
      locale.matchPrefixes.some((prefix) => tagMatchesPrefix(tag, prefix)),
    );
    if (matched) return matched.id;
  }
  return DEFAULT_LOCALE;
}
