import type { PrismaClient } from '@dsl-intelligence/database'
import { getPrisma } from '../../lib/prisma'
import { logger } from '../../lib/logger'

/**
 * INTEL-CLEANUP（B3/§11.5）：数据保留清理。
 *
 * 策略（安全 · 幂等 · 可观测）：
 * - IngestJob：保留最近 30 天（审计与调试窗口；更早的 RUNNING/FAILED 一并归档清除）；
 * - AiAnalysis：保留最近 90 天（成本落库历史；评分消费的是"最新成功"，旧分析无消费价值）；
 * - 已发布内容永不清理（Article/Brief/Insight 不在本任务范围）。
 *
 * 幂等：deleteMany 天然幂等（按时间窗）；重复执行无副作用。
 * 可观测：返回删除计数，经 withIngestJob 落 IngestJob.stats。
 */

export interface CleanupStats {
  jobsDeleted: number
  analysesDeleted: number
}

const JOB_RETENTION_DAYS = 30
const ANALYSIS_RETENTION_DAYS = 90

export class CleanupService {
  constructor(private readonly prisma: PrismaClient = getPrisma()) {}

  async run(): Promise<CleanupStats> {
    const jobCutoff = new Date(Date.now() - JOB_RETENTION_DAYS * 24 * 3_600_000)
    const analysisCutoff = new Date(Date.now() - ANALYSIS_RETENTION_DAYS * 24 * 3_600_000)

    const jobsDeleted = await this.prisma.ingestJob.deleteMany({
      where: { startedAt: { lt: jobCutoff } },
    })
    const analysesDeleted = await this.prisma.aiAnalysis.deleteMany({
      where: { createdAt: { lt: analysisCutoff } },
    })

    const stats: CleanupStats = {
      jobsDeleted: jobsDeleted.count,
      analysesDeleted: analysesDeleted.count,
    }
    logger.info(stats, 'cleanup: retention sweep done')
    return stats
  }
}
