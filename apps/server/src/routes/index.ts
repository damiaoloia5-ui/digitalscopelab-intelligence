import { Router } from 'express'
import { createAdminRouter } from '../modules/admin/admin.routes'
import { APP_VERSION, SERVICE_NAME } from '../version'
import { healthRouter } from './health.routes'

export const apiV1Router = Router()

apiV1Router.use('/health', healthRouter)
apiV1Router.use('/admin/intelligence', createAdminRouter())

// 端点自述（对齐生态 api-server 风格：根路径返回端点清单）
apiV1Router.get('/', (_req, res) => {
  res.json({
    name: SERVICE_NAME,
    version: APP_VERSION,
    // F-4 修正：补齐 briefs/insights 10 个端点（此前只列 6 项）
    endpoints: [
      'GET /api/v1/health',
      'GET /api/v1/health/ready',
      'GET /api/v1/admin/intelligence/overview',
      'GET /api/v1/admin/intelligence/articles',
      'POST /api/v1/admin/intelligence/articles/:id/moderate',
      'GET /api/v1/admin/intelligence/jobs',
      'POST /api/v1/admin/intelligence/jobs/:kind/trigger',
      'GET /api/v1/admin/intelligence/briefs',
      'POST /api/v1/admin/intelligence/briefs/generate',
      'GET /api/v1/admin/intelligence/briefs/:date',
      'PATCH /api/v1/admin/intelligence/briefs/:date',
      'POST /api/v1/admin/intelligence/briefs/:date/publish',
      'POST /api/v1/admin/intelligence/briefs/:date/unpublish',
      'GET /api/v1/admin/intelligence/insights',
      'POST /api/v1/admin/intelligence/insights',
      'PATCH /api/v1/admin/intelligence/insights/:id',
      'DELETE /api/v1/admin/intelligence/insights/:id',
    ],
  })
})
