import type { IngestJobKind, Prisma } from '@dsl-intelligence/database'
import { getPrisma } from '../../lib/prisma'
import { logger } from '../../lib/logger'

export interface JobRunResult<S> {
  skipped: boolean
  stats?: S
}

const STALE_RUNNING_MINUTES = 30

/** 与业务统计形状无关的幂等锁 + 状态落库（INT-005）。 */
export async function withIngestJob<S extends object>(
  kind: IngestJobKind,
  triggeredBy: string,
  fn: () => Promise<S>,
): Promise<JobRunResult<S>> {
  const prisma = getPrisma()
  const staleCutoff = new Date(Date.now() - STALE_RUNNING_MINUTES * 60_000)

  // 幂等锁：同 kind 存在未超时的 RUNNING 则跳过
  const running = await prisma.ingestJob.findFirst({
    where: { kind, status: 'RUNNING', startedAt: { gte: staleCutoff } },
    select: { id: true },
  })
  if (running) {
    logger.warn({ kind, runningId: running.id }, 'job: skipped, another run in flight')
    return { skipped: true }
  }

  const job = await prisma.ingestJob.create({ data: { kind, triggeredBy, status: 'RUNNING' } })
  try {
    const stats = await fn()
    await prisma.ingestJob.update({
      where: { id: job.id },
      data: {
        status: 'SUCCEEDED',
        finishedAt: new Date(),
        stats: stats as unknown as Prisma.InputJsonValue,
      },
    })
    return { skipped: false, stats }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    logger.error({ err, kind }, 'job: failed')
    await prisma.ingestJob.update({
      where: { id: job.id },
      data: { status: 'FAILED', finishedAt: new Date(), error: message.slice(0, 2000) },
    })
    throw err
  }
}
