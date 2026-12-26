import { resolveLocale, type AppLocale } from '@looma/shared';

export function localeFromRequest(req: {
  headers: Record<string, string | string[] | undefined>;
}): AppLocale {
  const header = req.headers['accept-language'];
  if (Array.isArray(header)) return resolveLocale(header[0]);
  return resolveLocale(header);
}
