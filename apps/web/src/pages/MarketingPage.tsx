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

const CAPABILITIES = ['canvas', 'shortcuts', 'library', 'collab', 'selfHost'] as const;
const PILLARS = ['create', 'collab', 'review'] as const;
const FEATURES = [
  'drawing',
  'library',
  'collab',
  'comments',
  'sharing',
  'export',
  'sketch',
  'styles',
] as const;
const USE_CASES = ['review', 'architecture', 'walkthrough', 'brainstorm'] as const;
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
              backgroundImage: 'radial-gradient(#D8DCE2 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          />
          <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:py-20">
            <div>
              <p className="text-[12px] font-medium tracking-[0.16em] text-[#2563EB]">
                {t('marketing.kicker')}
              </p>
              <h1 className="mt-3 max-w-xl text-[34px] font-semibold leading-[1.2] tracking-tight text-[#111827] sm:text-[42px]">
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
              <p className="mt-4 text-[12.5px] text-[#9CA3AF]">{t('marketing.heroHint')}</p>
            </div>
            <HeroDiagram />
          </div>
        </section>

        <section className="border-b border-[#E5E7EB] bg-white">
          <div className="mx-auto grid max-w-6xl gap-px bg-[#E5E7EB] sm:grid-cols-2 lg:grid-cols-5">
            {CAPABILITIES.map((key) => (
              <div key={key} className="bg-white px-5 py-4">
                <p className="text-[13px] font-medium text-[#111827]">
                  {t(`marketing.capability.${key}.title`)}
                </p>
                <p className="mt-1 text-[12px] leading-5 text-[#6B7280]">
                  {t(`marketing.capability.${key}.body`)}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="text-[22px] font-semibold text-[#111827]">
            {t('marketing.pillarsTitle')}
          </h2>
          <p className="mt-2 max-w-2xl text-[13.5px] leading-6 text-[#6B7280]">
            {t('marketing.pillarsBody')}
          </p>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {PILLARS.map((key, index) => (
              <article key={key} className="rounded-xl border border-[#E5E7EB] bg-white p-5">
                <span className="text-[12px] font-medium text-[#2563EB]">0{index + 1}</span>
                <h3 className="mt-2 text-[15px] font-semibold text-[#111827]">
                  {t(`marketing.pillar.${key}.title`)}
                </h3>
                <p className="mt-2 text-[13px] leading-6 text-[#6B7280]">
                  {t(`marketing.pillar.${key}.body`)}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="border-y border-[#E5E7EB] bg-white">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="text-[22px] font-semibold text-[#111827]">
              {t('marketing.featuresTitle')}
            </h2>
            <p className="mt-2 max-w-2xl text-[13.5px] leading-6 text-[#6B7280]">
              {t('marketing.featuresBody')}
            </p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((key) => (
                <article
                  key={key}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-5"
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
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="text-[22px] font-semibold text-[#111827]">
            {t('marketing.useTitle')}
          </h2>
          <p className="mt-2 max-w-2xl text-[13.5px] leading-6 text-[#6B7280]">
            {t('marketing.useBody')}
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {USE_CASES.map((key) => (
              <article key={key} className="rounded-xl border border-[#E5E7EB] bg-white p-5">
                <h3 className="text-[14.5px] font-semibold text-[#111827]">
                  {t(`marketing.use.${key}.title`)}
                </h3>
                <p className="mt-2 text-[13px] leading-6 text-[#6B7280]">
                  {t(`marketing.use.${key}.body`)}
                </p>
                <Link
                  to={withSiteLocale(locale, docsPathForSlug(useCaseDoc(key)))}
                  className="mt-3 inline-flex text-[12.5px] font-medium text-[#2563EB] hover:underline"
                >
                  {t('marketing.useLink')}
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section className="border-y border-[#E5E7EB] bg-white">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="text-[22px] font-semibold text-[#111827]">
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

        <section className="border-t border-[#E5E7EB] bg-white">
          <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-12 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="text-[22px] font-semibold text-[#111827]">
                {t('marketing.closeTitle')}
              </h2>
              <p className="mt-2 max-w-xl text-[13.5px] leading-6 text-[#6B7280]">
                {t('marketing.closeBody')}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to={startPath}
                className="inline-flex h-10 items-center rounded-lg bg-[#2563EB] px-4 text-[13.5px] font-medium text-white hover:bg-[#1D4ED8]"
              >
                {registered ? t('site.openWorkspace') : t('marketing.ctaStart')}
              </Link>
              <Link
                to={withSiteLocale(locale, docsPathForSlug('getting-started'))}
                className="inline-flex h-10 items-center rounded-lg border border-[#E5E7EB] bg-white px-4 text-[13.5px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
              >
                {t('marketing.ctaGuide')}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}

function useCaseDoc(key: (typeof USE_CASES)[number]) {
  if (key === 'architecture') return 'drawing';
  if (key === 'walkthrough') return 'collaboration';
  if (key === 'brainstorm') return 'library';
  return 'comments';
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
        viewBox="0 0 560 320"
        className="h-auto w-full"
        role="img"
        aria-label={t('marketing.previewLabel')}
      >
        <rect width="560" height="320" fill="#FAFAFA" />
        <pattern id="hero-dots" width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="#D8DCE2" />
        </pattern>
        <rect width="560" height="320" fill="url(#hero-dots)" />
        <rect x="16" y="48" width="36" height="196" rx="10" fill="#FFFFFF" stroke="#E5E7EB" />
        <rect x="24" y="60" width="20" height="20" rx="5" fill="#EFF6FF" />
        <rect x="27" y="66" width="14" height="8" rx="2" fill="#2563EB" />
        <rect x="26" y="92" width="16" height="12" rx="2" fill="none" stroke="#4B5563" strokeWidth="1.3" />
        <polygon points="34,114 44,122 34,130 24,122" fill="none" stroke="#4B5563" strokeWidth="1.3" />
        <rect x="25" y="142" width="18" height="14" rx="3" fill="#FEFCE8" stroke="#CA8A04" strokeWidth="1.2" />
        <path d="M26 176 C30 168 38 184 42 174" fill="none" stroke="#4B5563" strokeWidth="1.4" />
        <circle cx="34" cy="206" r="7" fill="none" stroke="#4B5563" strokeWidth="1.3" />

        <rect x="78" y="132" width="86" height="38" rx="19" fill="#FFFFFF" stroke="#1F2937" strokeWidth="1.5" />
        <text x="121" y="156" textAnchor="middle" fontSize="12" fill="#1F2937">
          {t('marketing.preview.start')}
        </text>
        <path d="M164 151 H204" stroke="#4B5563" strokeWidth="1.5" fill="none" />
        <polygon points="204,147 212,151 204,155" fill="#4B5563" />
        <rect x="212" y="128" width="108" height="46" rx="6" fill="#FFFFFF" stroke="#1F2937" strokeWidth="1.5" />
        <text x="266" y="156" textAnchor="middle" fontSize="12" fill="#1F2937">
          {t('marketing.preview.review')}
        </text>
        <path d="M320 151 H356" stroke="#4B5563" strokeWidth="1.5" fill="none" />
        <polygon points="356,147 364,151 356,155" fill="#4B5563" />
        <polygon points="412,118 458,151 412,184 366,151" fill="#FFFFFF" stroke="#1F2937" strokeWidth="1.5" />
        <text x="412" y="155" textAnchor="middle" fontSize="12" fill="#1F2937">
          {t('marketing.preview.decide')}
        </text>
        <path d="M412 184 V220 H456" stroke="#4B5563" strokeWidth="1.5" fill="none" />
        <polygon points="456,216 464,220 456,224" fill="#4B5563" />
        <rect x="464" y="200" width="56" height="40" rx="20" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.5" />
        <text x="492" y="225" textAnchor="middle" fontSize="11" fill="#1D4ED8">
          {t('marketing.preview.done')}
        </text>

        <rect x="86" y="48" width="92" height="62" rx="4" fill="#FEFCE8" stroke="#CA8A04" strokeWidth="1.3" />
        <text x="132" y="74" textAnchor="middle" fontSize="11" fill="#713F12">
          {t('marketing.preview.note')}
        </text>
        <text x="132" y="92" textAnchor="middle" fontSize="10" fill="#A16207">
          {t('marketing.preview.noteHint')}
        </text>

        <circle cx="292" cy="108" r="10" fill="#2563EB" />
        <text x="292" y="112" textAnchor="middle" fontSize="10" fill="#FFFFFF">
          1
        </text>
        <path
          d="M478 78 L492 104 L486 106 L498 128"
          fill="none"
          stroke="#2563EB"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="498" cy="128" r="3.5" fill="#2563EB" />
        <text x="486" y="68" fontSize="10" fill="#2563EB">
          {t('marketing.preview.peer')}
        </text>
      </svg>
    </div>
  );
}
