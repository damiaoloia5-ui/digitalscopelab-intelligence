import type { Metadata } from 'next'
import type { Locale } from './locales'
import { localePath } from './routing'

/** 生成 canonical + hreflang（zh 无前缀 / en /en，x-default 指 zh）。 */
export function pageMeta(
  locale: Locale,
  path: string,
  title: string,
  description?: string,
): Metadata {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3300'
  return {
    title,
    description,
    alternates: {
      canonical: `${site}${localePath(locale, path)}`,
      languages: {
        'zh-CN': `${site}${localePath('zh-CN', path)}`,
        'en-US': `${site}${localePath('en-US', path)}`,
        'x-default': `${site}${localePath('zh-CN', path)}`,
      },
    },
  }
}

export interface RawSearchParams {
  [key: string]: string | string[] | undefined
}

export function parsePageParam(sp: RawSearchParams): number {
  const raw = Array.isArray(sp.page) ? sp.page[0] : sp.page
  const parsed = Number.parseInt(String(raw ?? '1'), 10)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1
}

export function parseStringParam(sp: RawSearchParams, key: string): string | undefined {
  const raw = Array.isArray(sp[key]) ? (sp[key] as string[])[0] : sp[key]
  const value = typeof raw === 'string' ? raw.trim() : ''
  return value.length > 0 ? value.slice(0, 100) : undefined
}
