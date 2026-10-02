import './config/env-load'

import { createApp } from './app'
import { getEnv } from './config/env'
import { logger } from './lib/logger'
import { disconnectPrisma } from './lib/prisma'
import { startScheduler, stopScheduler } from './scheduler'

const env = getEnv()
const app = createApp()

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'dsl-intelligence-server listening')
})

if (env.INTELLIGENCE_PIPELINE_ENABLED) {
  startScheduler()
} else {
  logger.warn(
    'pipeline disabled (INTELLIGENCE_PIPELINE_ENABLED=false) — jobs via admin trigger only',
  )
}

function shutdown(signal: string): void {
  logger.info({ signal }, 'shutting down')
  stopScheduler()
  server.close(async () => {
    await disconnectPrisma().catch(() => {})
    process.exit(0)
  })
  // 兜底：连接未在 10s 内排空则强制退出
  setTimeout(() => process.exit(1), 10_000).unref()
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
