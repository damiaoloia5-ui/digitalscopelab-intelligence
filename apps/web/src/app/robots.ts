import type { MetadataRoute } from 'next'

import { siteOrigin } from '@/lib/i18n/page-helpers'

/**
 * robots.txt（与 SITE_INDEXABLE 同一开关）：未上线/预览环境整站 Disallow，
 * 生产可索引时放开并指向 sitemap。layout metadata 的 robots 字段与本文件
 * 共用同一环境开关，双通道保持一致。
 */
export default function robots(): MetadataRoute.Robots {
  const indexable = process.env.SITE_INDEXABLE === 'true'
  if (!indexable) {
    return { rules: { userAgent: '*', disallow: '/' } }
  }
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: `${siteOrigin()}/sitemap.xml`,
  }
}
