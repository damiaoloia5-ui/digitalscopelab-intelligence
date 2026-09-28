import { describe, expect, it } from 'vitest'

import type { PrismaClient } from '@dsl-intelligence/database'

import { PrismaIngestRepository } from './prisma-ingest.repository'

/**
 * INTEL-SOURCE-HEALTH（B3）回归：
 * 1. 指数退避熔断——连续失败 N 次后下次检查时间 = 基础间隔 × 2^min(N,5)；
 * 2. 成功抓取清零 consecutiveFailures（退避解除）；
 * 3. 失败累加计数 + lastError 落库；
 * 4. listDueSources 不返回退避未到期的源（无无限重试风暴）。
 */

const now = new Date('2026-09-28T12:00:00Z')

function makePrisma(sources: Array<Record<string, unknown>>) {
  const updates: Array<Record<string, unknown>> = []
  return {
    updates,
    prisma: {
      source: {
        findMany: async () => sources,
        update: async (args: Record<string, unknown>) => {
          updates.push(args)
          return {}
        },
      },
      article: {},
    } as unknown as PrismaClient,
  }
}

describe('INTEL-SOURCE-HEALTH 指数退避熔断', () => {
  it('连续失败 0 次：基础间隔到期即再抓', async () => {
    const { prisma } = makePrisma([
      {
        id: 1,
        code: 'ok-src',
        feedUrl: 'https://x/feed',
        tier: 'T1',
        language: 'en',
        defaultCategoryId: null,
        fetchConfig: { intervalMinutes: 30 },
        lastFetchedAt: new Date('2026-09-28T11:00:00Z'), // 60 分钟前 > 30 分钟基础
        consecutiveFailures: 0,
      },
    ])
    const repo = new PrismaIngestRepository(prisma)
    const due = await repo.listDueSources(now)
    expect(due).toHaveLength(1)
  })

  it('连续失败 3 次：基础 30min 退避为 4h，60 分钟前不算到期', async () => {
    const { prisma } = makePrisma([
      {
        id: 2,
        code: 'fused-src',
        feedUrl: 'https://x/feed',
        tier: 'T2',
        language: 'en',
        defaultCategoryId: null,
        fetchConfig: { intervalMinutes: 30 },
        lastFetchedAt: new Date('2026-09-28T11:00:00Z'), // 60 分钟前 < 30×2³=240 分钟
        consecutiveFailures: 3,
      },
    ])
    const repo = new PrismaIngestRepository(prisma)
    const due = await repo.listDueSources(now)
    expect(due).toHaveLength(0)
  })

  it('连续失败 3 次且超过 4h 退避窗：重新到期（稀疏重试，非永久熔断）', async () => {
    const { prisma } = makePrisma([
      {
        id: 3,
        code: 'recovering-src',
        feedUrl: 'https://x/feed',
        tier: 'T2',
        language: 'en',
        defaultCategoryId: null,
        fetchConfig: { intervalMinutes: 30 },
        lastFetchedAt: new Date('2026-09-28T07:00:00Z'), // 5h 前 > 4h 退避
        consecutiveFailures: 3,
      },
    ])
    const repo = new PrismaIngestRepository(prisma)
    const due = await repo.listDueSources(now)
    expect(due).toHaveLength(1)
  })

  it('失败退避封顶 2^5=32 倍（16h），不无限放大', async () => {
    const { prisma } = makePrisma([
      {
        id: 4,
        code: 'max-fuse',
        feedUrl: 'https://x/feed',
        tier: 'T3',
        language: 'en',
        defaultCategoryId: null,
        fetchConfig: { intervalMinutes: 30 },
        lastFetchedAt: new Date('2026-09-27T12:00:00Z'), // 24h 前 > 16h 封顶退避
        consecutiveFailures: 99,
      },
    ])
    const repo = new PrismaIngestRepository(prisma)
    const due = await repo.listDueSources(now)
    expect(due).toHaveLength(1)
  })

  it('updateSourceFetchStatus：FAILED 累加计数+记录错误；OK 清零+清错误', async () => {
    const { prisma, updates } = makePrisma([])
    const repo = new PrismaIngestRepository(prisma)
    await repo.updateSourceFetchStatus(1, 'FAILED', now, 'SSRF: private network blocked')
    await repo.updateSourceFetchStatus(1, 'FAILED', now)
    await repo.updateSourceFetchStatus(1, 'OK', now)
    expect(updates[0]).toMatchObject({
      where: { id: 1 },
      data: {
        lastStatus: 'FAILED',
        consecutiveFailures: { increment: 1 },
        lastError: 'SSRF: private network blocked',
      },
    })
    expect(updates[1]).toMatchObject({
      data: { consecutiveFailures: { increment: 1 }, lastError: 'fetch failed' },
    })
    expect(updates[2]).toMatchObject({
      data: { lastStatus: 'OK', consecutiveFailures: 0, lastError: null },
    })
  })
})
