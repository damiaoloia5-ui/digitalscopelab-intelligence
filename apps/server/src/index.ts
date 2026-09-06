import { createApp } from './app'
import { getEnv } from './config/env'
import { logger } from './lib/logger'

const env = getEnv()
const app = createApp()

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'dsl-intelligence-server listening')
})

function shutdown(signal: string): void {
  logger.info({ signal }, 'shutting down')
  server.close(() => process.exit(0))
  // 兜底：连接未在 10s 内排空则强制退出
  setTimeout(() => process.exit(1), 10_000).unref()
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
