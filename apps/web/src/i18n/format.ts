import { currentLocale } from './index';
import i18n from './index';

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(currentLocale(), {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(currentLocale());
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(currentLocale(), {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return i18n.t('comments.justNow');
  if (diff < 3_600_000) {
    return i18n.t('comments.minutesAgo', { count: Math.floor(diff / 60_000) });
  }
  if (diff < 86_400_000) {
    return i18n.t('comments.hoursAgo', { count: Math.floor(diff / 3_600_000) });
  }
  return formatDate(iso);
}
