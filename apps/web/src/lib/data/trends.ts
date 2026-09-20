import type { PrismaClient } from '@dsl-intelligence/database'
import { getPrisma } from '../prisma'

/**
 * TopicTrend 读取（Phase 6.6.4 I9）：7 日主题趋势。
 * 数据由 server 端 TREND 作业写入；无数据时返回空数组（不造假曲线）。
 */
export interface TopicTrendItem {
  topicSlug: string
  label: string
  score: number
  delta: number | null
  articleCount: number
  /** 近 7 日 score 序列（旧→新）；不足 3 点时调用方不绘制曲线 */
  series: number[]
}

const DAY_MS = 86_400_000

export async function latestTopicTrends(limit = 6): Promise<TopicTrendItem[]> {
  const prisma: PrismaClient = getPrisma()
  const latest = await prisma.topicTrend.findFirst({ orderBy: { trendDate: 'desc' } })
  if (!latest) return []

  const since = new Date(latest.trendDate.getTime() - 6 * DAY_MS)
  const top = await prisma.topicTrend.findMany({
    where: { trendDate: latest.trendDate },
    orderBy: { score: 'desc' },
    take: limit,
  })
  if (top.length === 0) return []

  const history = await prisma.topicTrend.findMany({
    where: { topicSlug: { in: top.map((row) => row.topicSlug) }, trendDate: { gte: since } },
    orderBy: { trendDate: 'asc' },
  })
  const bySlug = new Map<string, number[]>()
  for (const row of history) {
    const list = bySlug.get(row.topicSlug) ?? []
    list.push(row.score)
    bySlug.set(row.topicSlug, list)
  }

  return top.map((row) => ({
    topicSlug: row.topicSlug,
    label: row.label,
    score: row.score,
    delta: row.delta,
    articleCount: row.articleCount,
    series: bySlug.get(row.topicSlug) ?? [row.score],
  }))
}

/** I6：分类真实指标（24h / 7d / 重要度均值 / 期内头条 / TopicTrend delta） */
export interface CategoryMetrics {
  count24h: number
  count7d: number
  importanceMean: number | null
  topEvent: { id: number; title: string; importanceScore: number | null } | null
  trendDelta: number | null
  trendSeries: number[]
}

export async function categoryMetrics(slug: string): Promise<CategoryMetrics | null> {
  const prisma: PrismaClient = getPrisma()
  const category = await prisma.category.findUnique({ where: { slug }, select: { id: true } })
  if (!category) return null
  const since24h = new Date(Date.now() - DAY_MS)
  const since7d = new Date(Date.now() - 7 * DAY_MS)
  const where7d = {
    status: 'PUBLISHED' as const,
    categoryId: category.id,
    publishedAt: { gte: since7d },
  }
  const [count24h, agg7d, top, trend] = await Promise.all([
    prisma.article.count({
      where: { ...where7d, publishedAt: { gte: since24h } },
    }),
    prisma.article.aggregate({
      where: where7d,
      _avg: { importanceScore: true },
      _count: { _all: true },
    }),
    prisma.article.findFirst({
      where: where7d,
      select: { id: true, title: true, importanceScore: true },
      orderBy: [{ importanceScore: 'desc' }, { publishedAt: 'desc' }],
    }),
    (async () => {
      const latest = await prisma.topicTrend.findFirst({
        where: { topicSlug: slug },
        orderBy: { trendDate: 'desc' },
      })
      if (!latest) return null
      const since = new Date(latest.trendDate.getTime() - 6 * DAY_MS)
      const history = await prisma.topicTrend.findMany({
        where: { topicSlug: slug, trendDate: { gte: since } },
        orderBy: { trendDate: 'asc' },
      })
      return { delta: latest.delta, series: history.map((row) => row.score) }
    })(),
  ])
  return {
    count24h,
    count7d: agg7d._count._all,
    importanceMean: agg7d._avg.importanceScore,
    topEvent: top,
    trendDelta: trend?.delta ?? null,
    trendSeries: trend?.series ?? [],
  }
}
