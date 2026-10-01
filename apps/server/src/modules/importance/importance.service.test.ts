import { describe, expect, it } from 'vitest'

import type { PrismaClient } from '@prisma/client'

import { nextArticleStatus } from '../../lib/article-status'
import { ImportanceService } from './importance.service'

/**
 * F-0 / D3 红线回归：SCORE ≠ PUBLISH。
 * 评分只写分析元数据（importanceScore/signals）；PUBLISHED 仅可经人工/Admin
 * 发布流达成。调度与手动触发同走 container.importance.run()（admin.routes.ts
 * SCORE 分支）——单一业务路径，本套件即覆盖两侧。
 */

interface StubArticle {
  id: number
  status: 'INGESTED' | 'ENRICHED' | 'PUBLISHED' | 'REJECTED' | 'ARCHIVED'
  publishedAt: Date
  clusterKey: string | null
  sourceId: number
  sourceTier: 'T1' | 'T2' | 'T3'
  importanceScore: number | null
  statusChangedAt: Date | null
}

class MemoryScorePrisma {
  articles: StubArticle[]
  /** 捕获全部 article.update/updateMany 载荷（不变量断言的取证面） */
  updates: Array<{ where: { id: number }; data: Record<string, unknown> }> = []

  constructor(articles: StubArticle[]) {
    this.articles = articles
  }

  article = {
    // 服务层两次 findMany：首次 select 含 source.tier（评分主查询）；
    // 二次 select 含 sourceId（簇源计数）——按 select 形状路由。
    findMany: async (args: {
      select?: Record<string, unknown>
      where?: Record<string, unknown>
    }) => {
      const sel = args.select ?? {}
      if (sel['source'] !== undefined) {
        const statuses = (args.where?.status as { in: string[] })?.in ?? []
        return this.articles
          .filter((a) => statuses.includes(a.status) && a.clusterKey !== null)
          .map((a) => ({
            id: a.id,
            status: a.status,
            publishedAt: a.publishedAt,
            clusterKey: a.clusterKey,
            source: { tier: a.sourceTier },
          }))
      }
      const keys = ((args.where?.clusterKey as { in: string[] })?.in ?? []).filter(
        (k) => k !== undefined,
      )
      return this.articles
        .filter(
          (a) =>
            a.clusterKey !== null &&
            keys.includes(a.clusterKey as string) &&
            (args.where?.status as { in: string[] })?.in?.includes(a.status),
        )
        .map((a) => ({ clusterKey: a.clusterKey, sourceId: a.sourceId }))
    },
    update: async (args: { where: { id: number }; data: Record<string, unknown> }) => {
      this.updates.push(args)
      const target = this.articles.find((a) => a.id === args.where.id)
      if (target) {
        target.importanceScore = (args.data['importanceScore'] as number) ?? target.importanceScore
        if (args.data['status'] !== undefined) {
          // stub 忠实回放载荷（若红线被破坏，测试在此之后断言失败）
          target.status = args.data['status'] as StubArticle['status']
          target.statusChangedAt = new Date()
        }
      }
      return target
    },
    // 服务器内存优化轮：批量写路径——按签名分组 updateMany（展开为等价逐条取证）
    updateMany: async (args: {
      where: { id: { in: number[] } }
      data: Record<string, unknown>
    }) => {
      for (const id of args.where.id.in) {
        await this.article.update({ where: { id }, data: args.data })
      }
      return { count: args.where.id.in.length }
    },
  }

  aiAnalysis = {
    findMany: async () => [] as Array<Record<string, unknown>>,
  }
}

function seed(): StubArticle[] {
  const publishedAt = new Date('2026-09-21T10:00:00Z')
  return [
    // a1: 机器采集态——SCORE 的主要作用对象，必须保持非公开
    {
      id: 1,
      status: 'INGESTED',
      publishedAt,
      clusterKey: 'k1',
      sourceId: 1,
      sourceTier: 'T2',
      importanceScore: null,
      statusChangedAt: null,
    },
    // a2: 已富化待人工发布——同样不得被评分晋升
    {
      id: 2,
      status: 'ENRICHED',
      publishedAt,
      clusterKey: 'k1',
      sourceId: 2,
      sourceTier: 'T1',
      importanceScore: null,
      statusChangedAt: null,
    },
    // a3: 已人工发布的存量——评分可刷新其分数，但不得触碰其公开态
    {
      id: 3,
      status: 'PUBLISHED',
      publishedAt,
      clusterKey: 'k2',
      sourceId: 1,
      sourceTier: 'T1',
      importanceScore: null,
      statusChangedAt: new Date('2026-09-21T09:00:00Z'),
    },
    // a4: 已拒绝——评分查询的范围外，必须完全不动
    {
      id: 4,
      status: 'REJECTED',
      publishedAt,
      clusterKey: 'k3',
      sourceId: 3,
      sourceTier: 'T3',
      importanceScore: null,
      statusChangedAt: null,
    },
  ]
}

function makeService(articles: StubArticle[]) {
  const prisma = new MemoryScorePrisma(articles)
  const service = new ImportanceService(prisma as unknown as PrismaClient)
  return { prisma, service }
}

describe('ImportanceService — SCORE ≠ PUBLISH 不变量（F-0 / D3）', () => {
  it('INGESTED + SCORE 保持非公开：仅写分析元数据', async () => {
    const articles = seed()
    const { prisma, service } = makeService(articles)

    const stats = await service.run()

    // 评分正常工作：a1/a2/a3 被评分（a4 REJECTED 不在查询范围）
    expect(stats.scored).toBe(3)
    expect(stats.failed).toBe(0)
    expect(prisma.updates).toHaveLength(3)
    // 每一笔 update 载荷只允许分析元数据键——结构性排除任何状态写入
    for (const u of prisma.updates) {
      expect(Object.keys(u.data).sort()).toEqual(['importanceScore', 'signals'])
    }
    // 状态保持：INGESTED/ENRICHED 原样
    expect(articles[0]!.status).toBe('INGESTED')
    expect(articles[1]!.status).toBe('ENRICHED')
    // 评分确实落了分析元数据
    expect(articles[0]!.importanceScore).not.toBeNull()
  })

  it('重复 SCORE 仍保持非公开', async () => {
    const articles = seed()
    const { prisma, service } = makeService(articles)

    await service.run()
    await service.run()

    expect(prisma.updates).toHaveLength(6)
    for (const u of prisma.updates) {
      expect(Object.keys(u.data).sort()).toEqual(['importanceScore', 'signals'])
    }
    expect(articles[0]!.status).toBe('INGESTED')
    expect(articles[1]!.status).toBe('ENRICHED')
    expect(articles.filter((a) => a.status === 'PUBLISHED')).toHaveLength(1)
  })

  it('SCORE 无法绕过发布工作流：状态机只允许 ENRICHED→PUBLISHED 人工发布', async () => {
    const articles = seed()
    const { prisma, service } = makeService(articles)
    await service.run()

    // 状态机：INGESTED 不存在任何通往 PUBLISHED 的动作
    expect(nextArticleStatus('INGESTED', 'PUBLISH')).toBeNull()
    // 唯一发布路径：人工对 ENRICHED 执行 PUBLISH
    expect(nextArticleStatus('ENRICHED', 'PUBLISH')).toBe('PUBLISHED')
    // 评分载荷不含 status 字段——即评分在结构上无法表达状态变更
    expect(prisma.updates.some((u) => 'status' in u.data)).toBe(false)
    expect(prisma.updates.some((u) => 'statusChangedAt' in u.data)).toBe(false)
  })

  it('任何仅评分操作都不产生公开内容', async () => {
    const articles = seed()
    const { service } = makeService(articles)
    const humanPublishedAt = articles[2]!.statusChangedAt

    await service.run()
    await service.run()

    // 公开面成员 = 仅存量的人工发布条目；评分零新增
    expect(articles.filter((a) => a.status === 'PUBLISHED')).toHaveLength(1)
    // 存量公开条目：分数被刷新，但公开态与其时间戳不被触碰
    expect(articles[2]!.statusChangedAt).toEqual(humanPublishedAt)
    // 范围外条目零扰动
    expect(articles[3]!.importanceScore).toBeNull()
    expect(articles[3]!.status).toBe('REJECTED')
  })
})
