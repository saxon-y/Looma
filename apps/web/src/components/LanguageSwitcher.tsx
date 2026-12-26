import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  LOCALE_REGISTRY,
  parseSitePath,
  withSiteLocale,
  type AppLocale,
} from '@looma/shared';
import { changeLocale, currentLocale } from '../i18n';
import { navigate, useLocation } from '../lib/router';

export function LanguageSwitcher({
  className = '',
  syncSitePath = false,
}: {
  className?: string;
  syncSitePath?: boolean;
}) {
  const { t } = useTranslation();
  const locale = currentLocale();
  const location = useLocation();

  return (
    <label className={`flex items-center gap-1.5 ${className}`}>
      <span className="sr-only">{t('language.label')}</span>
      <select
        aria-label={t('language.label')}
        value={locale}
        onChange={(event) => {
          const next = event.target.value as AppLocale;
          void changeLocale(next).then(() => {
            if (!syncSitePath) return;
            const parsed = parseSitePath(location.pathname);
            navigate(`${withSiteLocale(next, parsed.pathname)}${location.search}`);
          });
        }}
        className="h-8 px-2 rounded-md border border-[#E5E7EB] bg-white text-[12px] text-[#374151] outline-none focus:border-[#2563EB]"
      >
        {LOCALE_REGISTRY.map((item) => (
          <option key={item.id} value={item.id}>
            {item.nativeName}
          </option>
        ))}
      </select>
    </label>
  );
}
