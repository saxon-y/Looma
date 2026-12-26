import i18n from './index';

const CODE_PATTERN = /^[A-Z][A-Z0-9_]+$/;

export function translateErrorCode(
  code?: string | null,
  fallback?: string | null,
  status?: number,
): string {
  if (code && i18n.exists(`errors.${code}`)) {
    return i18n.t(`errors.${code}`, { status });
  }
  if (fallback && CODE_PATTERN.test(fallback) && i18n.exists(`errors.${fallback}`)) {
    return i18n.t(`errors.${fallback}`);
  }
  if (fallback) return fallback;
  return i18n.t('errors.REQUEST_FAILED', { status: status ?? '' });
}

export function translateCaughtError(error: unknown, fallbackKey: string): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const apiError = error as { code?: string; message?: string; status?: number };
    return translateErrorCode(apiError.code, apiError.message, apiError.status);
  }
  if (error instanceof Error && error.message) {
    return translateErrorCode(undefined, error.message);
  }
  return i18n.t(fallbackKey);
}
