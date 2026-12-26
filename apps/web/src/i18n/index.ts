import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  SUPPORTED_LOCALES,
  resolveLocale,
  type AppLocale,
} from '@looma/shared';

const localeModules = import.meta.glob('./locales/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, Record<string, unknown>>;

function loadLocaleResources(): Record<string, { translation: Record<string, unknown> }> {
  const resources: Record<string, { translation: Record<string, unknown> }> = {};
  for (const locale of SUPPORTED_LOCALES) {
    const translation = localeModules[`./locales/${locale}.json`];
    if (!translation) {
      throw new Error(`Missing i18n resource for registered locale: ${locale}`);
    }
    resources[locale] = { translation };
  }
  return resources;
}

function readStoredLocale(): AppLocale | null {
  try {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
    return stored ? resolveLocale(stored) : null;
  } catch {
    return null;
  }
}

export function detectInitialLocale(): AppLocale {
  return readStoredLocale() ?? resolveLocale(navigator.language);
}

export function persistLocale(locale: AppLocale): void {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // ignore storage restriction
  }
}

export function applyDocumentLocale(locale: AppLocale): void {
  document.documentElement.lang = locale;
}

void i18n.use(initReactI18next).init({
  resources: loadLocaleResources(),
  lng: typeof window === 'undefined' ? DEFAULT_LOCALE : detectInitialLocale(),
  fallbackLng: DEFAULT_LOCALE,
  interpolation: { escapeValue: false },
  returnNull: false,
});

if (typeof window !== 'undefined') {
  applyDocumentLocale(resolveLocale(i18n.language));
  i18n.on('languageChanged', (lng) => {
    const locale = resolveLocale(lng);
    persistLocale(locale);
    applyDocumentLocale(locale);
  });
}

export async function changeLocale(locale: AppLocale): Promise<void> {
  persistLocale(locale);
  await i18n.changeLanguage(locale);
}

export function currentLocale(): AppLocale {
  return resolveLocale(i18n.language);
}

export default i18n;
