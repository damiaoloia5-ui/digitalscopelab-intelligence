import type { Metadata } from 'next'
import type { Locale } from './locales'
import { localePath } from './routing'

/**
 * 站点绝对地址（canonical / hreflang / metadataBase 唯一来源）。
 * Phase 6.7 审计修复：生产构建缺失 NEXT_PUBLIC_SITE_URL 时 fail-fast
 * （对齐 blog 仓 config.ts 策略）——否则 localhost 会进入 canonical。
 */
export function siteOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL
  if (raw === undefined || raw.trim().length === 0) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        '[site-origin] NEXT_PUBLIC_SITE_URL 未设置：生产环境拒绝使用 localhost 兜底（canonical/hreflang 将被污染）。请配置真实站点地址后重新构建。',
      )
    }
    return 'http://localhost:3300'
  }
  return raw.replace(/\/$/, '')
}

/** 生成 canonical + hreflang（zh 无前缀 / en /en，x-default 指 zh）。 */
export function pageMeta(
  locale: Locale,
  path: string,
  title: string,
  description?: string,
): Metadata {
  const site = siteOrigin()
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

/** INTEL-SEARCH-FILTERS：slug 参数（^[a-z0-9-]{1,64}$，不符返回 undefined） */
export function parseSlugParam(sp: RawSearchParams, key: string): string | undefined {
  const value = parseStringParam(sp, key)
  if (value === undefined) return undefined
  return /^[a-z0-9-]{1,64}$/.test(value) ? value : undefined
}

/** INTEL-SEARCH-FILTERS：日期参数（YYYY-MM-DD，不符返回 undefined） */
export function parseDateParam(sp: RawSearchParams, key: string): string | undefined {
  const value = parseStringParam(sp, key)
  if (value === undefined) return undefined
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined
}
