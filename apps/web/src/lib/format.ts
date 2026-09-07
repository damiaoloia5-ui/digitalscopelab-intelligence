import type { Locale } from './i18n/locales'

const LOCALE_TAGS: Record<Locale, string> = {
  'zh-CN': 'zh-CN',
  'en-US': 'en-US',
}

export function formatDateTime(date: Date | string, locale: Locale): string {
  const value = typeof date === 'string' ? new Date(date) : date
  return new Intl.DateTimeFormat(LOCALE_TAGS[locale], {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  }).format(value)
}

export function formatRelative(date: Date | string, locale: Locale, now = new Date()): string {
  const value = typeof date === 'string' ? new Date(date) : date
  const diffMs = now.getTime() - value.getTime()
  const minutes = Math.round(diffMs / 60_000)
  const rtf = new Intl.RelativeTimeFormat(LOCALE_TAGS[locale], { numeric: 'auto' })
  if (Math.abs(minutes) < 60) return rtf.format(-minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return rtf.format(-hours, 'hour')
  const days = Math.round(hours / 24)
  if (Math.abs(days) < 30) return rtf.format(-days, 'day')
  return formatDateTime(value, locale)
}

export function formatCount(n: number, locale: Locale): string {
  return new Intl.NumberFormat(LOCALE_TAGS[locale]).format(n)
}
