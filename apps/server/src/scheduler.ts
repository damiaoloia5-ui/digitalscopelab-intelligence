import cron, { type ScheduledTask } from 'node-cron'
import { getEnv } from './config/env'
import { getContainer, runBriefPipeline, runEnrichPipeline } from './container'
import { logger } from './lib/logger'
import { withIngestJob } from './modules/jobs/runner'

const tasks: ScheduledTask[] = []

export function startScheduler(): void {
  const env = getEnv()
  const container = getContainer()

  const fetchTask = cron.schedule(env.INGEST_FETCH_CRON, () => {
    void withIngestJob('FETCH', 'cron', () => container.ingest.runFetch()).catch(() => {})
  })
  const enrichTask = cron.schedule(env.INGEST_ENRICH_CRON, () => {
    // 自动驾驶（2026-10-03 用户裁定）：ENRICH 步骤统一走 runEnrichPipeline——
    // 旗标 INTELLIGENCE_AUTO_PUBLISH=true 时富化后自动发布（与手动触发同路径）。
    void withIngestJob('ENRICH', 'cron', () => runEnrichPipeline(container)).catch(() => {})
  })
  // INTEL-SCHED（B3/F-1）：SCORE/TREND 调度补齐——与手动触发同业务路径
  // （container.importance.run / container.trend.run），经 withIngestJob 幂等锁
  // 防重入（F-2 由 runner 的 RUNNING 检查承担）。SCORE 排在 ENRICH 之后半小时，
  // 让富化产出（aiConfidence 因子）可被评分消费；TREND 每小时全量快照。
  const scoreTask = cron.schedule(env.INGEST_SCORE_CRON, () => {
    void withIngestJob('SCORE', 'cron', () => container.importance.run()).catch(() => {})
  })
  const trendTask = cron.schedule(env.INGEST_TREND_CRON, () => {
    void withIngestJob('TREND', 'cron', () => container.trend.run()).catch(() => {})
  })
  const briefTask = cron.schedule(env.INGEST_BRIEF_CRON, () => {
    // 简报同样按旗标自动发布（runBriefPipeline：草稿 → PUBLISHED，含缓存失效）
    void withIngestJob('BRIEF', 'cron', () => runBriefPipeline(container)).catch(() => {})
  })
  // INTEL-CLEANUP：每日 03:40 保留期清扫（避开 brief 05:00 与整点任务）
  const cleanupTask = cron.schedule('40 3 * * *', () => {
    void withIngestJob('CLEANUP', 'cron', () => container.cleanup.run()).catch(() => {})
  })
  tasks.push(fetchTask, enrichTask, scoreTask, trendTask, briefTask, cleanupTask)
  logger.info(
    {
      fetch: env.INGEST_FETCH_CRON,
      enrich: env.INGEST_ENRICH_CRON,
      score: env.INGEST_SCORE_CRON,
      trend: env.INGEST_TREND_CRON,
      brief: env.INGEST_BRIEF_CRON,
      cleanup: '40 3 * * *',
    },
    'scheduler started',
  )
}

export function stopScheduler(): void {
  for (const task of tasks) task.stop()
  tasks.length = 0
}
