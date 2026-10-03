import { describe, expect, it } from 'vitest'

import type { PrismaClient } from '@prisma/client'

import { AutoPublishService } from './auto-publish.service'

/**
 * 自动驾驶发布层（2026-10-03 用户裁定：情报站全自动）：
 * - 只把 ENRICHED 批量晋升 PUBLISHED（AI 加工成功即发布）；
 * - REJECTED / ARCHIVED / INGESTED 永不被本服务触碰（人工裁决优先）；
 * - 发布副作用与 admin.moderate('PUBLISH') 一致：标签计数增量 +
 *   publishedAt / statusChangedAt 落库。
 */

interface StubArticle {
  id: number
  status: 'INGESTED' | 'ENRICHED' | 'PUBLISHED' | 'REJECTED' | 'ARCHIVED'
}

class MemoryAutoPublishPrisma {
  articles: StubArticle[]
  links: Array<{ articleId: number; tagId: number }>
  tags: Map<number, number>
  articleUpdates: Array<{ where: Record<string, unknown>; data: Record<string, unknown> }> = []
  publishedAtSeen: Date | null = null

  constructor(articles: StubArticle[], links: Array<{ articleId: number; tagId: number }> = []) {
    this.articles = articles
    this.links = links
    this.tags = new Map(links.map((l) => [l.tagId, 1]))
  }

  article = {
    findMany: async (args: { where: { status: string }; take?: number; select: unknown }) => {
      let rows = this.articles.filter((a) => a.status === args.where.status)
      if (args.take !== undefined) rows = rows.slice(0, args.take)
      return rows.map((a) => ({ id: a.id }))
    },
    updateMany: async (args: {
      where: { id: { in: number[] }; status: string }
      data: Record<string, unknown>
    }) => {
      this.articleUpdates.push({ where: args.where, data: args.data })
      this.publishedAtSeen = args.data['publishedAt'] as Date
      let count = 0
      for (const a of this.articles) {
        if (args.where.id.in.includes(a.id) && a.status === args.where.status) {
          a.status = 'PUBLISHED'
          count += 1
        }
      }
      return { count }
    },
  }

  articleTag = {
    findMany: async (args: { where: { articleId: { in: number[] } }; select: unknown }) =>
      this.links.filter((l) => args.where.articleId.in.includes(l.articleId)),
  }

  tag = {
    update: async (args: { where: { id: number }; data: { useCount: { increment: number } } }) => {
      const current = this.tags.get(args.where.id) ?? 0
      this.tags.set(args.where.id, current + args.data.useCount.increment)
      return { id: args.where.id }
    },
  }

  $transaction = async (fn: (tx: unknown) => Promise<unknown>) => fn(this)
}

function makeService(memory: MemoryAutoPublishPrisma, maxPerRun = 200): AutoPublishService {
  return new AutoPublishService(memory as unknown as PrismaClient, maxPerRun)
}

describe('AutoPublishService', () => {
  it('批量晋升 ENRICHED → PUBLISHED 并落 publishedAt/statusChangedAt', async () => {
    const memory = new MemoryAutoPublishPrisma([
      { id: 1, status: 'ENRICHED' },
      { id: 2, status: 'ENRICHED' },
    ])
    const stats = await makeService(memory).run()

    expect(stats).toEqual({ considered: 2, published: 2 })
    expect(memory.articles.every((a) => a.status === 'PUBLISHED')).toBe(true)
    expect(memory.articleUpdates).toHaveLength(1)
    expect(memory.publishedAtSeen).toBeInstanceOf(Date)
    expect(memory.articleUpdates[0]?.data['statusChangedAt']).toBeInstanceOf(Date)
  })

  it('不触碰 INGESTED / REJECTED / ARCHIVED / PUBLISHED（人工裁决优先）', async () => {
    const memory = new MemoryAutoPublishPrisma([
      { id: 1, status: 'INGESTED' },
      { id: 2, status: 'REJECTED' },
      { id: 3, status: 'ARCHIVED' },
      { id: 4, status: 'PUBLISHED' },
    ])
    const stats = await makeService(memory).run()

    expect(stats).toEqual({ considered: 0, published: 0 })
    expect(memory.articles.map((a) => [a.id, a.status])).toEqual([
      [1, 'INGESTED'],
      [2, 'REJECTED'],
      [3, 'ARCHIVED'],
      [4, 'PUBLISHED'],
    ])
  })

  it('发布副作用与 admin.moderate 一致：标签计数按篇增量', async () => {
    const memory = new MemoryAutoPublishPrisma(
      [
        { id: 1, status: 'ENRICHED' },
        { id: 2, status: 'ENRICHED' },
        { id: 3, status: 'ENRICHED' },
      ],
      [
        { articleId: 1, tagId: 10 },
        { articleId: 2, tagId: 10 },
        { articleId: 3, tagId: 20 },
      ],
    )
    await makeService(memory).run()

    expect(memory.tags.get(10)).toBe(3)
    expect(memory.tags.get(20)).toBe(2)
  })

  it('无候选时零写入；maxPerRun 限流本轮数量', async () => {
    const empty = new MemoryAutoPublishPrisma([])
    expect(await makeService(empty).run()).toEqual({ considered: 0, published: 0 })
    expect(empty.articleUpdates).toHaveLength(0)

    const capped = new MemoryAutoPublishPrisma(
      Array.from({ length: 5 }, (_, i) => ({ id: i + 1, status: 'ENRICHED' as const })),
    )
    const stats = await makeService(capped, 2).run()
    expect(stats).toEqual({ considered: 2, published: 2 })
  })
})
