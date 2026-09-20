import type { PrismaClient } from '@dsl-intelligence/database'
import { getPrisma } from '../prisma'
import { parseImportance, type SignalListItem } from './articles'

export interface EventCluster {
  clusterKey: string
  representative: SignalListItem
  sourceCount: number
  totalImportance: number
}

export interface DashboardStats {
  published24h: number
  activeCategories24h: number
  eventCount48h: number
  activeSources: number
}

export interface CategorySignal {
  slug: string
  nameZh: string
  nameEn: string
  count24h: number
  daily: number[] // 近 7 日每日计数（0=最旧）
}

const DAY_MS = 86_400_000

/** 事件聚簇：近 48h PUBLISHED 按 clusterKey 聚合，取 Top N（JS 聚合，量小可读优先）。 */
export async function topEventClusters(limit = 5): Promise<EventCluster[]> {
  const prisma: PrismaClient = getPrisma()
  const since = new Date(Date.now() - 2 * DAY_MS)
  const rows = await prisma.article.findMany({
    where: { status: 'PUBLISHED', publishedAt: { gte: since }, clusterKey: { not: null } },
    select: {
      id: true,
      title: true,
      url: true,
      language: true,
      publishedAt: true,
      importanceScore: true,
      summaryShort: true,
      clusterKey: true,
      signals: true,
      source: { select: { code: true, name: true, tier: true, homeUrl: true } },
      category: { select: { slug: true, nameZh: true, nameEn: true } },
      articleTags: { select: { tag: { select: { slug: true } } } },
    },
    orderBy: { publishedAt: 'desc' },
    take: 300,
  })

  const clusters = new Map<string, { items: typeof rows; sourceCodes: Set<string> }>()
  for (const row of rows) {
    const key = row.clusterKey
    if (!key) continue
    let cluster = clusters.get(key)
    if (!cluster) {
      cluster = { items: [], sourceCodes: new Set() }
      clusters.set(key, cluster)
    }
    cluster.items.push(row)
    cluster.sourceCodes.add(row.source.code)
  }

  return [...clusters.entries()]
    .map(([clusterKey, { items, sourceCodes }]) => {
      const representative = [...items].sort(
        (a, b) => (b.importanceScore ?? 0) - (a.importanceScore ?? 0),
      )[0]!
      const { signals, ...representativeRest } = representative
      const representativeListItem: SignalListItem = {
        ...representativeRest,
        importance: parseImportance(signals),
        tags: representative.articleTags.map((at) => at.tag.slug),
      }
      return {
        clusterKey,
        representative: representativeListItem,
        sourceCount: sourceCodes.size,
        totalImportance: items.reduce((sum, item) => sum + (item.importanceScore ?? 0), 0),
      }
    })
    .sort((a, b) => b.totalImportance - a.totalImportance || b.sourceCount - a.sourceCount)
    .slice(0, limit)
}

export async function dashboardStats(): Promise<DashboardStats> {
  const prisma: PrismaClient = getPrisma()
  const since24h = new Date(Date.now() - DAY_MS)
  const [published24h, activeCategories24h, activeSources] = await Promise.all([
    prisma.article.count({ where: { status: 'PUBLISHED', publishedAt: { gte: since24h } } }),
    prisma.article.groupBy({
      by: ['categoryId'],
      where: { status: 'PUBLISHED', publishedAt: { gte: since24h } },
    }),
    prisma.source.count({ where: { isActive: true } }),
  ])
  return {
    published24h,
    activeCategories24h: activeCategories24h.filter((r) => r.categoryId !== null).length,
    eventCount48h: (await topEventClusters(50)).length,
    activeSources,
  }
}

/** 分类信号强度（TickerStrip / 分类网格）：24h 计数 + 近 7 日 spark 数据。 */
export async function categorySignals(): Promise<CategorySignal[]> {
  const prisma: PrismaClient = getPrisma()
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    select: { id: true, slug: true, nameZh: true, nameEn: true, sortOrder: true },
    orderBy: { sortOrder: 'asc' },
  })
  const since7d = new Date(Date.now() - 7 * DAY_MS)
  const rows = await prisma.article.findMany({
    where: { status: 'PUBLISHED', publishedAt: { gte: since7d } },
    select: { categoryId: true, publishedAt: true },
  })

  return categories.map((category) => {
    const bucket = new Array<number>(7).fill(0)
    let count24h = 0
    const since24h = Date.now() - DAY_MS
    for (const row of rows) {
      if (row.categoryId !== category.id) continue
      const dayIndex = Math.max(
        0,
        Math.min(6, Math.floor((Date.now() - row.publishedAt.getTime()) / DAY_MS)),
      )
      const bucketIndex = 6 - dayIndex
      bucket[bucketIndex] = (bucket[bucketIndex] ?? 0) + 1
      if (row.publishedAt.getTime() >= since24h) count24h += 1
    }
    return {
      slug: category.slug,
      nameZh: category.nameZh,
      nameEn: category.nameEn,
      count24h,
      daily: bucket,
    }
  })
}

/** Brief 详情的 Impact 数据：优先 IMPACT 分析，回退 SUMMARY keyPoints。 */
export interface ImpactPoint {
  text: string
  confidence: number
}

export type ArticleImpact =
  | {
      source: 'IMPACT'
      industry: string
      developer: string
      futureWatch: string
      confidence: number
    }
  | { source: 'SUMMARY'; keyPoints: ImpactPoint[] }

export async function impactForArticle(articleId: number): Promise<ArticleImpact | null> {
  const prisma: PrismaClient = getPrisma()

  const impact = await prisma.aiAnalysis.findFirst({
    where: { articleId, kind: 'IMPACT', status: { in: ['OK', 'RETRIED'] } },
    orderBy: { createdAt: 'desc' },
  })
  if (impact) {
    const output = impact.output as {
      industry?: unknown
      developer?: unknown
      futureWatch?: unknown
      confidence?: unknown
    }
    if (
      typeof output.industry === 'string' &&
      typeof output.developer === 'string' &&
      typeof output.futureWatch === 'string' &&
      typeof output.confidence === 'number'
    ) {
      return {
        source: 'IMPACT',
        industry: output.industry,
        developer: output.developer,
        futureWatch: output.futureWatch,
        confidence: output.confidence,
      }
    }
  }

  const summary = await prisma.aiAnalysis.findFirst({
    where: { articleId, kind: 'SUMMARY_SHORT', status: { in: ['OK', 'RETRIED'] } },
    orderBy: { createdAt: 'desc' },
  })
  if (!summary) return null
  const output = summary.output as { keyPoints?: unknown }
  if (!Array.isArray(output.keyPoints)) return { source: 'SUMMARY', keyPoints: [] }
  const keyPoints: ImpactPoint[] = []
  for (const raw of output.keyPoints) {
    if (
      raw &&
      typeof raw === 'object' &&
      typeof (raw as { text?: unknown }).text === 'string' &&
      typeof (raw as { confidence?: unknown }).confidence === 'number'
    ) {
      keyPoints.push({
        text: (raw as { text: string }).text,
        confidence: (raw as { confidence: number }).confidence,
      })
    }
  }
  return { source: 'SUMMARY', keyPoints }
}
