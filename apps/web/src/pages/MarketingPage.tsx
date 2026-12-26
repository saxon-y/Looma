import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  WORKSPACE_PATH,
  docsPathForSlug,
  withSiteLocale,
  type AppLocale,
} from '@looma/shared';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { Link } from '../lib/router';
import { useAuthStore } from '../stores/useAuthStore';

const FEATURES = [
  'collab',
  'comments',
  'sharing',
  'export',
  'sketch',
] as const;

const STEPS = ['create', 'invite', 'review'] as const;

export function MarketingPage({ locale }: { locale: AppLocale }) {
  const { t } = useTranslation();
  const actor = useAuthStore((s) => s.actor);
  const registered = actor?.type === 'user';
  const docsPath = withSiteLocale(locale, docsPathForSlug('index'));
  const startPath = registered
    ? WORKSPACE_PATH
    : `/login?returnTo=${encodeURIComponent(WORKSPACE_PATH)}`;

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA] text-[#1F2937]">
      <SiteHeader locale={locale} current="home" />

      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-[#E5E7EB]">
          <div
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{
              backgroundImage:
                'radial-gradient(#D8DCE2 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          />
          <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-20">
            <div>
              <p className="text-[12px] font-medium tracking-[0.16em] text-[#2563EB]">
                {t('marketing.kicker')}
              </p>
              <h1 className="mt-3 max-w-xl text-[34px] font-semibold leading-[1.2] tracking-tight text-[#111827] sm:text-[40px]">
                {t('marketing.heroTitle')}
              </h1>
              <p className="mt-4 max-w-lg text-[15px] leading-7 text-[#4B5563]">
                {t('marketing.heroBody')}
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  to={startPath}
                  className="inline-flex h-10 items-center rounded-lg bg-[#2563EB] px-4 text-[13.5px] font-medium text-white hover:bg-[#1D4ED8]"
                >
                  {registered ? t('site.openWorkspace') : t('marketing.ctaStart')}
                </Link>
                <Link
                  to={docsPath}
                  className="inline-flex h-10 items-center rounded-lg border border-[#E5E7EB] bg-white px-4 text-[13.5px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
                >
                  {t('marketing.ctaDocs')}
                </Link>
              </div>
            </div>
            <HeroDiagram />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="text-[20px] font-semibold text-[#111827]">
            {t('marketing.featuresTitle')}
          </h2>
          <p className="mt-2 max-w-2xl text-[13.5px] leading-6 text-[#6B7280]">
            {t('marketing.featuresBody')}
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((key) => (
              <article
                key={key}
                className="rounded-xl border border-[#E5E7EB] bg-white p-5"
              >
                <h3 className="text-[14.5px] font-semibold text-[#111827]">
                  {t(`marketing.feature.${key}.title`)}
                </h3>
                <p className="mt-2 text-[13px] leading-6 text-[#6B7280]">
                  {t(`marketing.feature.${key}.body`)}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="border-y border-[#E5E7EB] bg-white">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="text-[20px] font-semibold text-[#111827]">
              {t('marketing.stepsTitle')}
            </h2>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {STEPS.map((key, index) => (
                <article key={key} className="rounded-xl border border-[#E5E7EB] p-5">
                  <span className="text-[12px] font-medium text-[#2563EB]">
                    0{index + 1}
                  </span>
                  <h3 className="mt-2 text-[14.5px] font-semibold text-[#111827]">
                    {t(`marketing.step.${key}.title`)}
                  </h3>
                  <p className="mt-2 text-[13px] leading-6 text-[#6B7280]">
                    {t(`marketing.step.${key}.body`)}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="grid gap-8 rounded-xl border border-[#E5E7EB] bg-white p-6 lg:grid-cols-[1fr_1.1fr] lg:p-8">
            <div>
              <h2 className="text-[20px] font-semibold text-[#111827]">
                {t('marketing.selfHostTitle')}
              </h2>
              <p className="mt-3 text-[13.5px] leading-6 text-[#6B7280]">
                {t('marketing.selfHostBody')}
              </p>
              <Link
                to={withSiteLocale(locale, docsPathForSlug('self-host'))}
                className="mt-5 inline-flex text-[13px] font-medium text-[#2563EB] hover:underline"
              >
                {t('marketing.selfHostLink')}
              </Link>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4 text-[12.5px] leading-6 text-[#1F2937]">
              <code>{`cp .env.example .env
docker compose up --build -d`}</code>
            </pre>
          </div>
        </section>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}

function HeroDiagram() {
  const { t } = useTranslation();
  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-[0_2px_10px_rgba(0,0,0,0.05)]">
      <div className="mb-3 flex items-center justify-between text-[11.5px] text-[#9CA3AF]">
        <span>{t('marketing.previewLabel')}</span>
        <span>{t('marketing.previewMeta')}</span>
      </div>
      <svg
        viewBox="0 0 540 280"
        className="h-auto w-full"
        role="img"
        aria-label={t('marketing.previewLabel')}
      >
        <rect width="540" height="280" fill="#FAFAFA" />
        <pattern id="hero-dots" width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="#D8DCE2" />
        </pattern>
        <rect width="540" height="280" fill="url(#hero-dots)" />
        <rect x="36" y="108" width="92" height="40" rx="20" fill="#FFFFFF" stroke="#1F2937" strokeWidth="1.5" />
        <text x="82" y="133" textAnchor="middle" fontSize="12" fill="#1F2937">
          {t('marketing.preview.start')}
        </text>
        <path d="M128 128 H176" stroke="#4B5563" strokeWidth="1.5" fill="none" />
        <polygon points="176,124 184,128 176,132" fill="#4B5563" />
        <rect x="184" y="104" width="112" height="48" rx="6" fill="#FFFFFF" stroke="#1F2937" strokeWidth="1.5" />
        <text x="240" y="133" textAnchor="middle" fontSize="12" fill="#1F2937">
          {t('marketing.preview.review')}
        </text>
        <path d="M296 128 H344" stroke="#4B5563" strokeWidth="1.5" fill="none" />
        <polygon points="344,124 352,128 344,132" fill="#4B5563" />
        <polygon points="400,96 448,128 400,160 352,128" fill="#FFFFFF" stroke="#1F2937" strokeWidth="1.5" />
        <text x="400" y="132" textAnchor="middle" fontSize="12" fill="#1F2937">
          {t('marketing.preview.decide')}
        </text>
        <path d="M400 160 V196 H448" stroke="#4B5563" strokeWidth="1.5" fill="none" />
        <polygon points="448,192 456,196 448,200" fill="#4B5563" />
        <rect x="456" y="176" width="52" height="40" rx="20" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.5" />
        <text x="482" y="201" textAnchor="middle" fontSize="11" fill="#1D4ED8">
          {t('marketing.preview.done')}
        </text>
        <circle cx="268" cy="86" r="10" fill="#2563EB" />
        <text x="268" y="90" textAnchor="middle" fontSize="10" fill="#FFFFFF">
          1
        </text>
      </svg>
    </div>
  );
}
