import { PrismaClient } from '@prisma/client'

import type { TrendLine } from '../brief/composer'

/**
 * TREND 任务（Phase 6.5.4）：把趋势计算真正落库。
 * - TopicTrend：每分类当日计数 + 相对前 7 日增量（momentum）；
 * - TrendSnapshot：GLOBAL 当日平均 importance（score）+ delta；
 * - 全部来自真实 Article 聚合，公式版本化，幂等 upsert。
 */
export const TREND_FORMULA_VERSION = 't1'

export interface TrendStats {
  topics: number
  globalScore: number | null
  globalDelta: number | null
}

const DAY_MS = 86_400_000

export class TrendService {
  constructor(private readonly prisma: PrismaClient) {}

  async run(now: Date = new Date()): Promise<TrendStats> {
    const today = utcDay(now)
    const weekAgo = new Date(today.getTime() - 7 * DAY_MS)
    const twoWeeksAgo = new Date(today.getTime() - 14 * DAY_MS)

    // ---- TopicTrend：分类维度 ----
    const [current, previous, categories] = await Promise.all([
      this.prisma.article.groupBy({
        by: ['categoryId'],
        where: { publishedAt: { gte: weekAgo }, status: { not: 'REJECTED' } },
        _count: { _all: true },
        _avg: { importanceScore: true },
      }),
      this.prisma.article.groupBy({
        by: ['categoryId'],
        where: { publishedAt: { gte: twoWeeksAgo, lt: weekAgo }, status: { not: 'REJECTED' } },
        _count: { _all: true },
        _avg: { importanceScore: true },
      }),
      this.prisma.category.findMany({ select: { id: true, slug: true, nameZh: true } }),
    ])
    const catById = new Map(categories.map((c) => [c.id, c]))
    const prevByCat = new Map(previous.map((r) => [r.categoryId, r]))

    let topics = 0
    for (const row of current) {
      if (row.categoryId === null) continue
      const category = catById.get(row.categoryId)
      if (!category) continue
      const prev = prevByCat.get(row.categoryId)?._count._all ?? 0
      const count = row._count._all
      // momentum：周环比变化率（prev=0 时为满档 1，代表从无到有）
      const momentum = prev === 0 ? (count > 0 ? 1 : 0) : (count - prev) / prev
      await this.prisma.topicTrend.upsert({
        where: { trendDate_topicSlug: { trendDate: today, topicSlug: category.slug } },
        create: {
          trendDate: today,
          topicSlug: category.slug,
          label: category.nameZh,
          score: Math.round((row._avg.importanceScore ?? 0) * 10) / 10,
          delta: count - prev,
          articleCount: count,
          momentum: Math.round(momentum * 100) / 100,
        },
        update: {
          label: category.nameZh,
          score: Math.round((row._avg.importanceScore ?? 0) * 10) / 10,
          delta: count - prev,
          articleCount: count,
          momentum: Math.round(momentum * 100) / 100,
        },
      })
      topics += 1
    }

    // ---- TrendSnapshot：GLOBAL 平均 importance ----
    const [curAvg, prevAvg] = await Promise.all([
      this.prisma.article.aggregate({
        where: { publishedAt: { gte: weekAgo }, status: { not: 'REJECTED' } },
        _avg: { importanceScore: true },
      }),
      this.prisma.article.aggregate({
        where: { publishedAt: { gte: twoWeeksAgo, lt: weekAgo }, status: { not: 'REJECTED' } },
        _avg: { importanceScore: true },
      }),
    ])
    const score = curAvg._avg.importanceScore
    const prevScore = prevAvg._avg.importanceScore
    const globalScore = score === null ? null : Math.round(score * 10) / 10
    const globalDelta =
      score === null || prevScore === null ? null : Math.round((score - prevScore) * 10) / 10

    await this.prisma.trendSnapshot.upsert({
      where: {
        snapshotDate_scope_scopeKey: { snapshotDate: today, scope: 'GLOBAL', scopeKey: 'all' },
      },
      create: {
        snapshotDate: today,
        scope: 'GLOBAL',
        scopeKey: 'all',
        score: globalScore ?? 0,
        delta: globalDelta,
        formulaVersion: TREND_FORMULA_VERSION,
        components: { topics, articles7d: current.reduce((n, r) => n + r._count._all, 0) },
      },
      update: {
        score: globalScore ?? 0,
        delta: globalDelta,
        formulaVersion: TREND_FORMULA_VERSION,
        components: { topics, articles7d: current.reduce((n, r) => n + r._count._all, 0) },
      },
    })

    return { topics, globalScore, globalDelta }
  }

  /** 简报 TRENDS 段与 Signals 页共用：从 TopicTrend 读最新一天 */
  async latestTopicTrends(limit = 6): Promise<TrendLine[]> {
    const latest = await this.prisma.topicTrend.findFirst({ orderBy: { trendDate: 'desc' } })
    if (latest === null) return []
    const rows = await this.prisma.topicTrend.findMany({
      where: { trendDate: latest.trendDate },
      orderBy: { articleCount: 'desc' },
      take: limit,
    })
    return rows.map((r) => ({ label: r.label, count: r.articleCount, delta: r.delta ?? 0 }))
  }
}

function utcDay(date: Date): Date {
  const d = new Date(date)
  d.setUTCHours(0, 0, 0, 0)
  return d
}
