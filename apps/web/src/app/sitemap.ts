import type { MetadataRoute } from 'next'

import { getPrisma } from '@/lib/prisma'
import { localePath } from '@/lib/i18n/routing'
import { siteOrigin } from '@/lib/i18n/page-helpers'
import type { Locale } from '@/lib/i18n/locales'

/**
 * sitemap.xml（SITE_INDEXABLE=true 时输出；否则返回空表，配合 robots Disallow）。
 * - 静态路由：双语树各一份（zh 无前缀 / en /en 前缀）
 * - 动态路由：已发布信号详情（与 listPublishedSignals 同一 status 过滤口径）
 * - /graph 不入表（决策 #4：隐藏实验页）；/api/* 与搜索参数页不入表
 */
export const revalidate = 3600

const STATIC_PATHS = [
  '/signals',
  '/brief',
  '/categories',
  '/companies',
  '/technologies',
  '/sources',
  '/tags',
  '/methodology',
  '/search',
] as const

const LOCALES: readonly Locale[] = ['zh-CN', 'en-US'] as const

const SIGNAL_SITEMAP_LIMIT = 2000

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (process.env.SITE_INDEXABLE !== 'true') return []
  const site = siteOrigin()

  const entries: MetadataRoute.Sitemap = []
  for (const locale of LOCALES) {
    entries.push({
      url: `${site}${localePath(locale, '/')}`,
      changeFrequency: 'daily',
      priority: 1,
    })
    for (const path of STATIC_PATHS) {
      entries.push({
        url: `${site}${localePath(locale, path)}`,
        changeFrequency: 'daily',
        priority: 0.7,
      })
    }
  }

  const prisma = getPrisma()
  const signals = await prisma.article.findMany({
    where: { status: 'PUBLISHED' },
    select: { id: true, publishedAt: true },
    orderBy: { publishedAt: 'desc' },
    take: SIGNAL_SITEMAP_LIMIT,
  })
  for (const signal of signals) {
    for (const locale of LOCALES) {
      entries.push({
        url: `${site}${localePath(locale, `/signals/${signal.id}`)}`,
        lastModified: signal.publishedAt,
        changeFrequency: 'weekly',
        priority: 0.5,
      })
    }
  }
  return entries
}
