import { DEFAULT_LOCALE, type Locale } from './locales'

/** locale → URL 前缀：zh-CN 无前缀（默认树），en-US 挂 /en —— 对齐 blog 仓路由模式 */
const LOCALE_PREFIXES: Record<Locale, string> = {
  'zh-CN': '',
  'en-US': '/en',
}

/** M2 扩展 alternates / x-default（hreflang）。 */
export function localePath(locale: Locale, path = '/'): string {
  const clean = path === '/' ? '' : path
  const prefix = LOCALE_PREFIXES[locale] ?? ''
  if (locale === DEFAULT_LOCALE) return clean || '/'
  return `${prefix}${clean}` || prefix || '/'
}
