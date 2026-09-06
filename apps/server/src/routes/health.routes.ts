import { Router } from 'express'
import { HealthResponseSchema, type HealthResponse } from '@dsl-intelligence/shared'
import { APP_VERSION, SERVICE_NAME } from '../version'

export const healthRouter = Router()

healthRouter.get('/', (_req, res) => {
  const body: HealthResponse = {
    status: 'ok',
    service: SERVICE_NAME,
    version: APP_VERSION,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  }
  HealthResponseSchema.parse(body)
  res.json(body)
})

healthRouter.get('/ready', (_req, res) => {
  const checks = [
    { name: 'env', ok: true },
    // M1 起追加：{ name: 'database', ok: await prisma.$queryRaw`SELECT 1` }
  ]
  const degraded = checks.some((c) => !c.ok)
  res.status(degraded ? 503 : 200).json({
    status: degraded ? 'degraded' : 'ok',
    checks,
  })
})
