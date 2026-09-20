import { PrismaClient } from '@prisma/client'

import { logger } from '../../lib/logger'
import { scoreImportance } from './importance'

import type { Prisma } from '@prisma/client'

/**
 * SCORE 任务（Phase 6.5.2）：为全部有效文章计算确定性 importance。
 * 写入 Article.importanceScore + Article.signals.importance（解释结构）。
 * 幂等：重跑覆盖（因子随簇源数/时效变化而更新）。
 */
export interface ScoreStats {
  scored: number
  skipped: number
  failed: number
}

interface ClusterCountRow {
  clusterKey: string
  sourceCount: number
}

export class ImportanceService {
  constructor(private readonly prisma: PrismaClient) {}

  async run(): Promise<ScoreStats> {
    const stats: ScoreStats = { scored: 0, skipped: 0, failed: 0 }

    const articles = await this.prisma.article.findMany({
      where: { status: { in: ['INGESTED', 'ENRICHED', 'PUBLISHED'] }, clusterKey: { not: null } },
      select: {
        id: true,
        status: true,
        publishedAt: true,
        clusterKey: true,
        source: { select: { tier: true } },
      },
      take: 1000,
      orderBy: { publishedAt: 'desc' },
    })
    if (articles.length === 0) return stats

    // 簇级独立源数（一次查询，内存聚合）
    const clusterRows = await this.prisma.article.findMany({
      where: {
        status: { in: ['INGESTED', 'ENRICHED', 'PUBLISHED'] },
        clusterKey: { in: articles.map((a) => a.clusterKey!) },
      },
      select: { clusterKey: true, sourceId: true },
    })
    const clusterSources = new Map<string, Set<number>>()
    for (const row of clusterRows) {
      if (!row.clusterKey) continue
      const set = clusterSources.get(row.clusterKey) ?? new Set<number>()
      set.add(row.sourceId)
      clusterSources.set(row.clusterKey, set)
    }
    const clusterCounts: Map<string, ClusterCountRow> = new Map(
      [...clusterSources.entries()].map(([key, set]) => [
        key,
        { clusterKey: key, sourceCount: set.size },
      ]),
    )

    // AI IMPACT 置信度（最新成功分析）
    const impacts = await this.prisma.aiAnalysis.findMany({
      where: { kind: 'IMPACT', status: { not: 'FAILED' } },
      select: { articleId: true, output: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    })
    const impactConfidence = new Map<number, number>()
    for (const row of impacts) {
      if (impactConfidence.has(row.articleId)) continue // 已取最新
      const confidence = (row.output as { confidence?: unknown } | null)?.confidence
      if (typeof confidence === 'number') impactConfidence.set(row.articleId, confidence)
    }

    for (const article of articles) {
      try {
        const cluster = clusterCounts.get(article.clusterKey!)
        const signals = scoreImportance({
          sourceTier: article.source.tier as 'T1' | 'T2' | 'T3',
          sourceCount: cluster?.sourceCount ?? 1,
          publishedAt: article.publishedAt,
          aiConfidence: impactConfidence.get(article.id) ?? null,
        })
        await this.prisma.article.update({
          where: { id: article.id },
          data: {
            importanceScore: signals.score,
            // Prisma Json 输入要求可索引类型；ImportanceSignals 为严格接口 → 结构化转型
            signals: {
              importance: signals as unknown as Prisma.InputJsonValue,
            },
            // Phase 6.5.2 确定性发表策略：SCORE 即审校——已评分的 INGESTED 文章
            // 晋升 PUBLISHED（进入公开面与简报池）；REJECTED/ARCHIVED 不动。
            ...(article.status === 'INGESTED'
              ? { status: 'PUBLISHED' as const, statusChangedAt: new Date() }
              : {}),
          },
        })
        stats.scored += 1
      } catch (err) {
        stats.failed += 1
        logger.warn({ err, articleId: article.id }, 'score: article failed')
      }
    }
    return stats
  }
}
