import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { WORKSPACE_PATH } from '@looma/shared';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { translateCaughtError } from '../i18n/errors';
import { api, ApiError } from '../lib/api';
import { Link, navigate } from '../lib/router';
import { useAuthStore } from '../stores/useAuthStore';

type Mode = 'otp' | 'password';

interface Captcha {
  id: string;
  image: string;
}

export function LoginPage({ intent = 'login' }: { intent?: 'login' | 'register' }) {
  const { t } = useTranslation();
  const actor = useAuthStore((s) => s.actor);
  const loading = useAuthStore((s) => s.loading);
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const googleConfigured = useAuthStore((s) => s.googleConfigured);

  const [mode, setMode] = useState<Mode>('otp');
  const [email, setEmail] = useState('');
  const [captcha, setCaptcha] = useState<Captcha | null>(null);
  const [captchaCode, setCaptchaCode] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [mailed, setMailed] = useState(false);

  const usingPassword = intent === 'login' && mode === 'password';
  const returnTo =
    new URLSearchParams(window.location.search).get('returnTo') || WORKSPACE_PATH;

  async function loadCaptcha() {
    const next = await api.issueCaptcha();
    setCaptcha(next);
    setCaptchaCode('');
  }

  useEffect(() => {
    void loadCaptcha().catch((caught: unknown) =>
      setError(translateCaughtError(caught, 'auth.captchaLoadFailed')),
    );
    const params = new URLSearchParams(window.location.search);
    if (params.get('error') === 'google') {
      setError(t('auth.googleFailed'));
    }
  }, [t]);

  useEffect(() => {
    if (!loading && actor?.type === 'user') {
      navigate(returnTo.startsWith('/') ? returnTo : WORKSPACE_PATH, true);
    }
  }, [actor, loading, returnTo]);

  async function requestCode() {
    if (!captcha) return;
    setBusy(true);
    setError('');
    try {
      const result = await api.sendEmailCode({
        email,
        captchaId: captcha.id,
        captchaCode,
      });
      setCodeSent(true);
      setMailed(!result.devCode);
      if (result.devCode) setCode(result.devCode);
    } catch (caught) {
      setMailed(false);
      setError(translateCaughtError(caught, 'auth.sendFailed'));
      await loadCaptcha();
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (usingPassword && !captcha) return;
    if (intent === 'register' && password && password !== confirm) {
      setError(t('auth.passwordMismatch'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.login(
        usingPassword
          ? {
              mode: 'password',
              email,
              password,
              captchaId: captcha?.id,
              captchaCode,
            }
          : {
              mode: 'otp',
              email,
              code,
              password: intent === 'register' && password ? password : undefined,
            },
      );
      await fetchMe();
      navigate(returnTo.startsWith('/') ? returnTo : WORKSPACE_PATH);
    } catch (caught) {
      const message =
        caught instanceof ApiError && caught.code === 'PASSWORD_NOT_SET'
          ? t('auth.passwordNotSet')
          : translateCaughtError(caught, 'auth.loginFailed');
      setError(message);
      if (usingPassword) await loadCaptcha();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#1F2937] flex items-center justify-center px-4 py-10">
      <form
        className="w-full max-w-[400px] bg-white border border-[#E5E7EB] rounded-xl p-6 shadow-xs"
        onSubmit={(event) => {
          event.preventDefault();
          void (!usingPassword && !codeSent ? requestCode() : submit());
        }}
      >
        <div className="flex items-center justify-between gap-2.5 mb-5">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/logo.png" alt="Looma" className="w-7 h-7 rounded-md object-contain" />
            <span className="text-[16px] font-semibold text-[#111827]">Looma</span>
          </Link>
          <LanguageSwitcher />
        </div>
        <h1 className="text-[20px] font-semibold text-[#111827]">
          {intent === 'register' ? t('auth.registerHeading') : t('auth.loginHeading')}
        </h1>
        <p className="text-[13px] text-[#6B7280] mt-1.5 mb-5 leading-relaxed">
          {intent === 'register' ? t('auth.registerHint') : t('auth.loginHint')}
        </p>

        {intent === 'login' && (
          <div className="grid grid-cols-2 gap-1 p-1 mb-4 rounded-lg bg-[#F3F4F6]">
            <button
              type="button"
              onClick={() => {
                setMode('otp');
                setError('');
                setCodeSent(false);
                setMailed(false);
              }}
              className={`h-8 rounded-md text-[12.5px] font-medium ${
                mode === 'otp' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#6B7280]'
              }`}
            >
              {t('auth.otpTab')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('password');
                setError('');
              }}
              className={`h-8 rounded-md text-[12.5px] font-medium ${
                mode === 'password' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#6B7280]'
              }`}
            >
              {t('auth.passwordTab')}
            </button>
          </div>
        )}

        <label className="block mb-3">
          <span className="mb-1.5 block text-[12.5px] text-[#6B7280]">{t('auth.email')}</span>
          <input
            className="w-full h-9 px-3 text-[13px] border border-[#E5E7EB] focus:border-[#2563EB] rounded-md outline-none"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>

        {(usingPassword || !codeSent) && (
          <div className="flex items-end gap-2 mb-3">
            <label className="block min-w-0 flex-1">
              <span className="mb-1.5 block text-[12.5px] text-[#6B7280]">{t('auth.captcha')}</span>
              <input
                className="w-full h-9 px-3 text-[13px] border border-[#E5E7EB] focus:border-[#2563EB] rounded-md outline-none"
                autoComplete="off"
                required
                value={captchaCode}
                onChange={(event) => setCaptchaCode(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="h-9 w-[112px] shrink-0 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] overflow-hidden"
              onClick={() => void loadCaptcha()}
              aria-label={t('auth.refreshCaptcha')}
            >
              {captcha ? (
                <img src={captcha.image} alt={t('auth.captchaAlt')} className="h-full w-full object-contain" />
              ) : (
                <span className="text-[12px] text-[#9CA3AF]">{t('auth.loading')}</span>
              )}
            </button>
          </div>
        )}

        {!usingPassword && codeSent && (
          <label className="block mb-3">
            <span className="mb-1.5 block text-[12.5px] text-[#6B7280]">{t('auth.otpCode')}</span>
            <input
              className="w-full h-9 px-3 text-[13px] border border-[#E5E7EB] focus:border-[#2563EB] rounded-md outline-none"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
            {mailed ? (
              <span className="mt-1.5 block text-[12px] text-[#6B7280]">
                {t('auth.otpMailed')}
              </span>
            ) : (
              <span className="mt-1.5 block text-[12px] text-[#6B7280]">
                {t('auth.otpDev')}
              </span>
            )}
          </label>
        )}

        {usingPassword && (
          <label className="block mb-3">
            <span className="mb-1.5 block text-[12.5px] text-[#6B7280]">{t('auth.password')}</span>
            <input
              className="w-full h-9 px-3 text-[13px] border border-[#E5E7EB] focus:border-[#2563EB] rounded-md outline-none"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
        )}

        {intent === 'register' && codeSent && (
          <>
            <label className="block mb-3">
              <span className="mb-1.5 block text-[12.5px] text-[#6B7280]">
                {t('auth.passwordOptional')}
              </span>
              <input
                className="w-full h-9 px-3 text-[13px] border border-[#E5E7EB] focus:border-[#2563EB] rounded-md outline-none"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <label className="block mb-3">
              <span className="mb-1.5 block text-[12.5px] text-[#6B7280]">{t('auth.confirmPassword')}</span>
              <input
                className="w-full h-9 px-3 text-[13px] border border-[#E5E7EB] focus:border-[#2563EB] rounded-md outline-none"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
              />
            </label>
          </>
        )}

        {error && <p className="mb-3 text-[12.5px] text-[#DC2626]">{error}</p>}

        <button
          type="submit"
          disabled={busy || loading}
          className="w-full h-9 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium disabled:opacity-40"
        >
          {busy
            ? t('auth.pleaseWait')
            : !usingPassword && !codeSent
              ? t('auth.sendCode')
              : intent === 'register'
                ? t('auth.finishRegister')
                : t('auth.loginHeading')}
        </button>

        <a
          href={
            googleConfigured
              ? `/api/oauth/google?returnTo=${encodeURIComponent(returnTo)}`
              : undefined
          }
          className={`mt-3 w-full h-9 rounded-md border border-[#E5E7EB] text-[12.5px] font-medium flex items-center justify-center ${
            googleConfigured
              ? 'bg-white hover:bg-[#F9FAFB] text-[#374151]'
              : 'bg-[#F9FAFB] text-[#9CA3AF] pointer-events-none'
          }`}
          title={googleConfigured ? t('auth.googleReadyTitle') : t('auth.googleMissingTitle')}
        >
          {googleConfigured ? t('auth.google') : t('auth.googleMissing')}
        </a>

        <div className="mt-4 text-center text-[12.5px]">
          {intent === 'register' ? (
            <Link to="/login" className="text-[#2563EB] hover:underline">
              {t('auth.toLogin')}
            </Link>
          ) : (
            <Link to="/register" className="text-[#2563EB] hover:underline">
              {t('auth.toRegister')}
            </Link>
          )}
        </div>
        <p className="mt-3 text-[12px] text-[#9CA3AF] text-center">
          {t('auth.ttlHint')}
        </p>
      </form>
    </div>
  );
}
