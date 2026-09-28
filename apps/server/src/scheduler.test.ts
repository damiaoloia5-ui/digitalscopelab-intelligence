import { describe, expect, it, vi } from 'vitest'

/**
 * INTEL-SCHED（B3/F-1/F-2）回归：
 * 1. scheduler 注册全部 5 类任务（FETCH/ENRICH/SCORE/TREND/BRIEF）；
 * 2. SCORE/TREND cron 触发走 withIngestJob 同一业务路径（调度=手动，单一实现）；
 * 3. withIngestJob 幂等锁：同 kind 未超时 RUNNING 直接 skip。
 */

const cronSchedule = vi.fn()
const cronStop = vi.fn()
vi.mock('node-cron', () => ({
  default: {
    schedule: (expr: string, fn: () => void) => {
      cronSchedule(expr, fn)
      return { stop: cronStop }
    },
  },
}))

const runFetch = vi.fn(async () => ({ created: 0 }))
const enrichRun = vi.fn(async () => ({ enriched: 0 }))
const importanceRun = vi.fn(async () => ({ scored: 0, skipped: 0, failed: 0 }))
const trendRun = vi.fn(async () => ({ snapshots: 0 }))
const briefGenerate = vi.fn(async () => ({ created: false }))
vi.mock('./container', () => ({
  getContainer: () => ({
    ingest: { runFetch },
    enrich: { run: enrichRun },
    importance: { run: importanceRun },
    trend: { run: trendRun },
    cleanup: { run: vi.fn(async () => ({ jobsDeleted: 0, analysesDeleted: 0 })) },
    brief: { generateDraft: briefGenerate },
  }),
}))

const findFirst = vi.fn(async () => null)
const create = vi.fn(async (data: { kind: string }) => ({ id: `job-${data.kind}` }))
const update = vi.fn(async (args: { data: { status: string } }) => ({ id: 'x', ...args.data }))
vi.mock('./lib/prisma', () => ({
  getPrisma: () => ({
    ingestJob: {
      findFirst,
      create,
      update,
    },
  }),
}))

vi.mock('./config/env', () => ({
  getEnv: () => ({
    INGEST_FETCH_CRON: '*/30 * * * *',
    INGEST_ENRICH_CRON: '*/15 * * * *',
    INGEST_SCORE_CRON: '15,45 * * * *',
    INGEST_TREND_CRON: '5 * * * *',
    INGEST_BRIEF_CRON: '0 5 * * *',
    LOG_LEVEL: 'info',
  }),
}))

describe('scheduler（INTEL-SCHED）', () => {
  it('注册 5 类 cron 任务，含 SCORE 与 TREND', async () => {
    const { startScheduler, stopScheduler } = await import('./scheduler')
    startScheduler()
    const expressions = cronSchedule.mock.calls.map((call) => call[0] as string)
    expect(expressions).toContain('*/30 * * * *') // FETCH
    expect(expressions).toContain('*/15 * * * *') // ENRICH
    expect(expressions).toContain('15,45 * * * *') // SCORE
    expect(expressions).toContain('5 * * * *') // TREND
    expect(expressions).toContain('0 5 * * *') // BRIEF
    expect(cronSchedule).toHaveBeenCalledTimes(6)
    stopScheduler()
  })

  it('SCORE cron 触发走 withIngestJob 同业务路径（container.importance.run）', async () => {
    const { startScheduler, stopScheduler } = await import('./scheduler')
    startScheduler()
    const scoreCallback = cronSchedule.mock.calls.find(
      (call) => (call[0] as string) === '15,45 * * * *',
    )![1] as () => void
    scoreCallback()
    await vi.waitFor(() => expect(importanceRun).toHaveBeenCalledTimes(1))
    // 落库：RUNNING → SUCCEEDED，triggeredBy=cron（可观测）
    expect(create).toHaveBeenCalledWith({
      data: { kind: 'SCORE', triggeredBy: 'cron', status: 'RUNNING' },
    })
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'SUCCEEDED' }) }),
    )
    stopScheduler()
  })

  it('TREND cron 触发走 container.trend.run', async () => {
    const { startScheduler, stopScheduler } = await import('./scheduler')
    startScheduler()
    const trendCallback = cronSchedule.mock.calls.find(
      (call) => (call[0] as string) === '5 * * * *',
    )![1] as () => void
    trendCallback()
    await vi.waitFor(() => expect(trendRun).toHaveBeenCalledTimes(1))
    stopScheduler()
  })
})

describe('withIngestJob 幂等锁（F-2）', () => {
  it('同 kind 存在未超时 RUNNING → skipped，业务函数不执行', async () => {
    const { withIngestJob } = await import('./modules/jobs/runner')
    findFirst.mockResolvedValueOnce({ id: 42 } as unknown as null)
    const business = vi.fn(async () => ({ ok: true }))
    const result = await withIngestJob('SCORE', 'cron', business)
    expect(result.skipped).toBe(true)
    expect(business).not.toHaveBeenCalled()
  })

  it('无 RUNNING → 正常执行并落 SUCCEEDED（stats 持久化）', async () => {
    const { withIngestJob } = await import('./modules/jobs/runner')
    findFirst.mockResolvedValueOnce(null)
    const result = await withIngestJob('TREND', 'manual', async () => ({ snapshots: 3 }))
    expect(result).toEqual({ skipped: false, stats: { snapshots: 3 } })
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'SUCCEEDED', stats: { snapshots: 3 } }),
      }),
    )
  })

  it('业务失败 → 落 FAILED + error 消息，异常上抛', async () => {
    const { withIngestJob } = await import('./modules/jobs/runner')
    findFirst.mockResolvedValueOnce(null)
    await expect(
      withIngestJob('SCORE', 'cron', async () => {
        throw new Error('engine exploded')
      }),
    ).rejects.toThrow('engine exploded')
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'FAILED', error: 'engine exploded' }),
      }),
    )
  })
})
