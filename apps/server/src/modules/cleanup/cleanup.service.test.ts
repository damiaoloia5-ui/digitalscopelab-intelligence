import { describe, expect, it } from 'vitest'

import type { PrismaClient } from '@dsl-intelligence/database'

import { CleanupService } from './cleanup.service'

/** INTEL-CLEANUP（B3/§11.5）：保留期清理——安全 · 幂等 · 可观测 */

function makePrisma() {
  const calls: Array<{ model: string; where: unknown }> = []
  return {
    calls,
    prisma: {
      ingestJob: {
        deleteMany: async (args: { where: unknown }) => {
          calls.push({ model: 'ingestJob', where: args.where })
          return { count: 12 }
        },
      },
      aiAnalysis: {
        deleteMany: async (args: { where: unknown }) => {
          calls.push({ model: 'aiAnalysis', where: args.where })
          return { count: 340 }
        },
      },
    } as unknown as PrismaClient,
  }
}

describe('CleanupService（INTEL-CLEANUP）', () => {
  it('清理窗口：IngestJob 30 天 / AiAnalysis 90 天（已发布内容不在范围）', async () => {
    const { calls, prisma } = makePrisma()
    const service = new CleanupService(prisma)
    const before = Date.now()
    const stats = await service.run()

    expect(stats).toEqual({ jobsDeleted: 12, analysesDeleted: 340 })
    expect(calls).toHaveLength(2)
    expect(calls[0]!.model).toBe('ingestJob')
    const jobCutoff = (calls[0]!.where as { startedAt: { lt: Date } }).startedAt.lt.getTime()
    expect(jobCutoff).toBeLessThan(before - 29 * 24 * 3_600_000)
    expect(jobCutoff).toBeGreaterThan(before - 31 * 24 * 3_600_000)

    expect(calls[1]!.model).toBe('aiAnalysis')
    const analysisCutoff = (calls[1]!.where as { createdAt: { lt: Date } }).createdAt.lt.getTime()
    expect(analysisCutoff).toBeLessThan(before - 89 * 24 * 3_600_000)
    // 不触碰 Article/Brief/Insight（无对应调用）
    expect(calls.some((c) => c.model !== 'ingestJob' && c.model !== 'aiAnalysis')).toBe(false)
  })

  it('幂等：重复执行同样只按时间窗删除（无累积副作用）', async () => {
    const { calls, prisma } = makePrisma()
    const service = new CleanupService(prisma)
    await service.run()
    await service.run()
    expect(calls).toHaveLength(4) // 每轮固定 2 个 deleteMany，参数形状不变
  })
})
