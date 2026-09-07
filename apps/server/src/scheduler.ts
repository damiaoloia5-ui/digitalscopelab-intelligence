import cron, { type ScheduledTask } from 'node-cron'
import { getEnv } from './config/env'
import { getContainer } from './container'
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
    void withIngestJob('ENRICH', 'cron', () => container.enrich.run()).catch(() => {})
  })
  tasks.push(fetchTask, enrichTask)
  logger.info({ fetch: env.INGEST_FETCH_CRON, enrich: env.INGEST_ENRICH_CRON }, 'scheduler started')
}

export function stopScheduler(): void {
  for (const task of tasks) task.stop()
  tasks.length = 0
}
