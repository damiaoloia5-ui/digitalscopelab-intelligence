import { Router } from 'express'
import type { ArticleStatus } from '@dsl-intelligence/database'
import { PageQuerySchema } from '@dsl-intelligence/shared'
import { getEnv } from '../../config/env'
import { requireServiceToken } from '../../middleware/service-token'
import { withIngestJob } from '../jobs/runner'
import { getContainer } from '../../container'
import { AdminServiceError, ModerateBodySchema } from './admin.service'

const articleStatuses = ['INGESTED', 'ENRICHED', 'PUBLISHED', 'REJECTED', 'ARCHIVED'] as const

function parseStatus(value: unknown): ArticleStatus | undefined {
  return typeof value === 'string' && (articleStatuses as readonly string[]).includes(value)
    ? (value as ArticleStatus)
    : undefined
}

/**
 * 管理写面（M1 最小切片；M4 由 api-server 代理接入 DigitalScope Admin）。
 * 全部挂 requireServiceToken + no-store；管理员身份与审计在 platform 侧。
 */
export function createAdminRouter(): Router {
  const router = Router()
  router.use(requireServiceToken(getEnv().INTELLIGENCE_SERVICE_TOKEN))
  router.use((_, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    next()
  })

  router.get('/overview', async (_req, res, next) => {
    try {
      res.json(await getContainer().admin.overview())
    } catch (err) {
      next(err)
    }
  })

  router.get('/articles', async (req, res, next) => {
    try {
      const page = PageQuerySchema.parse({ page: req.query.page })
      res.json(
        await getContainer().admin.listQueue({
          status: parseStatus(req.query.status),
          page: page.page,
        }),
      )
    } catch (err) {
      next(err)
    }
  })

  router.post('/articles/:id/moderate', async (req, res, next) => {
    try {
      const id = Number.parseInt(String(req.params.id), 10)
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'invalid article id' } })
        return
      }
      const body = ModerateBodySchema.parse(req.body)
      res.json(await getContainer().admin.moderate(id, body.action, body.reason))
    } catch (err) {
      if (err instanceof AdminServiceError) {
        res.status(err.status).json({ error: { code: err.code, message: err.message } })
        return
      }
      next(err)
    }
  })

  router.get('/jobs', async (req, res, next) => {
    try {
      const page = PageQuerySchema.parse({ page: req.query.page })
      res.json(await getContainer().admin.listJobs(page.page))
    } catch (err) {
      next(err)
    }
  })

  router.post('/jobs/:kind/trigger', async (req, res, next) => {
    try {
      const kind = String(req.params.kind)
      const adminId = req.header('x-admin-id')
      const triggeredBy = adminId ? `admin:${adminId}` : 'manual'
      const container = getContainer()
      if (kind === 'FETCH') {
        res.json(await withIngestJob('FETCH', triggeredBy, () => container.ingest.runFetch()))
        return
      }
      if (kind === 'ENRICH') {
        res.json(await withIngestJob('ENRICH', triggeredBy, () => container.enrich.run()))
        return
      }
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: `job kind ${kind} not triggerable in M1` },
      })
    } catch (err) {
      if (err instanceof AdminServiceError) {
        res.status(err.status).json({ error: { code: err.code, message: err.message } })
        return
      }
      next(err)
    }
  })

  return router
}
