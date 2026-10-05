import { PrismaClient } from '@prisma/client'

import { logger } from '../../lib/logger'
import { classifyArticle } from './classify'
import { scoreImportance } from './importance'

import type { Prisma } from '@prisma/client'

/**
 * SCORE 任务（Phase 6.5.2 · W1-C2 v3）：为全部有效文章计算确定性 importance。
 * 写入 Article.importanceScore + Article.signals.importance（解释结构，
 * 含 modelVersion=factor 明细——每篇即评分快照，历史可重解释）。
 * 幂等：重跑覆盖（因子随簇源数/时效/相关性变化而更新；版本回退后重跑即回滚分数）。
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
        title: true,
        publishedAt: true,
        clusterKey: true,
        source: { select: { tier: true, reliabilityScore: true } },
        category: { select: { slug: true } },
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

    // AI IMPACT 置信度（最新成功分析）。
    // 服务器内存优化轮：限定在本批文章（articleId IN），此前为全表加载
    // （历史分析含完整 output JSON，随时间无界增长）
    const impacts = await this.prisma.aiAnalysis.findMany({
      where: {
        kind: 'IMPACT',
        status: { not: 'FAILED' },
        articleId: { in: articles.map((a) => a.id) },
      },
      select: { articleId: true, output: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    })
    const impactConfidence = new Map<number, number>()
    for (const row of impacts) {
      if (impactConfidence.has(row.articleId)) continue // 已取最新
      const confidence = (row.output as { confidence?: unknown } | null)?.confidence
      if (typeof confidence === 'number') impactConfidence.set(row.articleId, confidence)
    }

    // 服务器内存优化轮：逐条 UPDATE（最多 1000 次串行往返/每轮，cron 每日多次）
    // 改为按「评分结果签名」分组批量 updateMany——同签名文章共享一次写。
    // 评分输入仅四因子，实际签名数通常为个位到几十，写入次数下降 1-2 个数量级。
    const updateGroups = new Map<string, { ids: number[]; score: number; signals: unknown }>()
    for (const article of articles) {
      try {
        const cluster = clusterCounts.get(article.clusterKey!)
        // v3：确定性科技相关性分类（零 AI）——离题内容压分、活动宣传稿减分
        const classified = classifyArticle({
          title: article.title,
          categorySlug: article.category?.slug ?? null,
        })
        const signals = scoreImportance({
          sourceTier: article.source.tier as 'T1' | 'T2' | 'T3',
          sourceReliability: article.source.reliabilityScore ?? null,
          sourceCount: cluster?.sourceCount ?? 1,
          publishedAt: article.publishedAt,
          aiConfidence: impactConfidence.get(article.id) ?? null,
          techRelevance: classified.techRelevance,
          techReason: classified.reason,
          promoLike: classified.promoLike,
        })
        const key = `${signals.score}|${JSON.stringify(signals)}`
        const group = updateGroups.get(key)
        if (group === undefined) {
          updateGroups.set(key, { ids: [article.id], score: signals.score, signals })
        } else {
          group.ids.push(article.id)
        }
        stats.scored += 1
      } catch (err) {
        stats.failed += 1
        logger.warn({ err, articleId: article.id }, 'score: article failed')
      }
    }
    for (const { ids, score, signals } of updateGroups.values()) {
      try {
        await this.prisma.article.updateMany({
          where: { id: { in: ids } },
          data: {
            importanceScore: score,
            // Prisma Json 输入要求可索引类型；ImportanceSignals 为严格接口 → 结构化转型
            signals: { importance: signals as unknown as Prisma.InputJsonValue },
            // 红线（D3/F-0）：评分只写分析元数据，绝不写 status/statusChangedAt——
            // PUBLISHED 仅可经人工/Admin 发布流（nextArticleStatus：ENRICHED→PUBLISHED）达成。
          },
        })
      } catch (err) {
        stats.failed += Math.min(ids.length, stats.scored)
        logger.warn({ err, count: ids.length }, 'score: batch update failed')
      }
    }
    return stats
  }
}
