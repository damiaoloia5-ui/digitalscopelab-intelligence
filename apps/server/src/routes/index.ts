import { Router } from 'express'
import { APP_VERSION, SERVICE_NAME } from '../version'
import { healthRouter } from './health.routes'

export const apiV1Router = Router()

apiV1Router.use('/health', healthRouter)

// 端点自述（对齐生态 api-server 风格：根路径返回端点清单）
apiV1Router.get('/', (_req, res) => {
  res.json({
    name: SERVICE_NAME,
    version: APP_VERSION,
    endpoints: ['GET /api/v1/health', 'GET /api/v1/health/ready'],
  })
})
