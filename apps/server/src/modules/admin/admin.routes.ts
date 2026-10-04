import { Router, type Response } from 'express'
import type { ArticleStatus } from '@dsl-intelligence/database'
import { ZodError, z } from 'zod'
import { PageQuerySchema } from '@dsl-intelligence/shared'
import { getEnv } from '../../config/env'
import { requireServiceToken } from '../../middleware/service-token'
import { withIngestJob } from '../jobs/runner'
import { getContainer, runBriefPipeline, runEnrichPipeline } from '../../container'
import {
  AdminServiceError,
  InsightBodySchema,
  InsightPatchSchema,
  ModerateBodySchema,
} from './admin.service'
import { SourceBodySchema, SourcePatchSchema } from './sources.service'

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
        res.json(await withIngestJob('ENRICH', triggeredBy, () => runEnrichPipeline(container)))
        return
      }
      if (kind === 'TREND') {
        res.json(await withIngestJob('TREND', triggeredBy, () => container.trend.run()))
        return
      }
      if (kind === 'SCORE') {
        res.json(await withIngestJob('SCORE', triggeredBy, () => container.importance.run()))
        return
      }
      if (kind === 'BRIEF') {
        res.json(await withIngestJob('BRIEF', triggeredBy, () => runBriefPipeline(container)))
        return
      }
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: `job kind ${kind} not triggerable` },
      })
    } catch (err) {
      if (err instanceof AdminServiceError) {
        res.status(err.status).json({ error: { code: err.code, message: err.message } })
        return
      }
      next(err)
    }
  })

  // ---- Daily Brief（M3）：generate → edit → publish 发布链 ----

  router.get('/briefs', async (req, res, next) => {
    try {
      const page = PageQuerySchema.parse({ page: req.query.page })
      res.json(await getContainer().brief.listBriefs(page.page))
    } catch (err) {
      next(err)
    }
  })

  router.post('/briefs/generate', async (req, res, next) => {
    try {
      const date =
        typeof req.body?.date === 'string' ? new Date(`${req.body.date}T00:00:00.000Z`) : new Date()
      if (Number.isNaN(date.getTime())) {
        res
          .status(400)
          .json({ error: { code: 'VALIDATION_ERROR', message: 'invalid date (YYYY-MM-DD)' } })
        return
      }
      res.json(await getContainer().brief.generateDraft(date))
    } catch (err) {
      mapServiceError(res, err, next)
    }
  })

  router.get('/briefs/:date', async (req, res, next) => {
    try {
      const brief = await getContainer().brief.getBrief(String(req.params.date))
      if (!brief) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'brief not found' } })
        return
      }
      res.json(brief)
    } catch (err) {
      next(err)
    }
  })

  const BriefPatchSchema = z.object({
    editorNote: z.string().max(2000).optional(),
    titleZh: z.string().max(200).optional(),
    titleEn: z.string().max(200).optional(),
    sections: z
      .array(
        z.object({
          id: z.number().int().positive(),
          title: z.string().max(200).optional(),
          bodyMarkdown: z.string().max(8000).optional(),
          sectionOrder: z.number().int().optional(),
        }),
      )
      .max(10)
      .optional(),
  })

  router.patch('/briefs/:date', async (req, res, next) => {
    try {
      const body = BriefPatchSchema.parse(req.body)
      res.json(await getContainer().brief.update(String(req.params.date), body))
    } catch (err) {
      if (err instanceof ZodError) {
        res
          .status(400)
          .json({ error: { code: 'VALIDATION_ERROR', message: 'invalid brief patch' } })
        return
      }
      mapServiceError(res, err, next)
    }
  })

  router.post('/briefs/:date/publish', async (req, res, next) => {
    try {
      const adminId = Number.parseInt(String(req.header('x-admin-id') ?? ''), 10)
      const adminName = String(req.header('x-admin-name') ?? 'digitalscope-admin')
      res.json(
        await getContainer().brief.publish(
          String(req.params.date),
          Number.isInteger(adminId) ? adminId : null,
          adminName,
        ),
      )
    } catch (err) {
      mapServiceError(res, err, next)
    }
  })

  router.post('/briefs/:date/unpublish', async (req, res, next) => {
    try {
      res.json(await getContainer().brief.unpublish(String(req.params.date)))
    } catch (err) {
      mapServiceError(res, err, next)
    }
  })

  // ---- Human Insight Layer（M3 正式启用）----

  router.get('/insights', async (req, res, next) => {
    try {
      const targetType =
        req.query.targetType === 'ARTICLE' ||
        req.query.targetType === 'CATEGORY' ||
        req.query.targetType === 'BRIEF'
          ? req.query.targetType
          : undefined
      const targetId = Number.parseInt(String(req.query.targetId ?? ''), 10)
      res.json(
        await getContainer().insights.list(
          targetType,
          Number.isInteger(targetId) ? targetId : undefined,
        ),
      )
    } catch (err) {
      next(err)
    }
  })

  router.post('/insights', async (req, res, next) => {
    try {
      res.json(await getContainer().insights.create(InsightBodySchema.parse(req.body)))
    } catch (err) {
      if (err instanceof ZodError) {
        res
          .status(400)
          .json({ error: { code: 'VALIDATION_ERROR', message: 'invalid insight body' } })
        return
      }
      next(err)
    }
  })

  router.patch('/insights/:id', async (req, res, next) => {
    try {
      const id = Number.parseInt(String(req.params.id), 10)
      if (!Number.isInteger(id)) throw new AdminServiceError(400, 'VALIDATION_ERROR', 'invalid id')
      res.json(await getContainer().insights.update(id, InsightPatchSchema.parse(req.body)))
    } catch (err) {
      if (err instanceof ZodError) {
        res
          .status(400)
          .json({ error: { code: 'VALIDATION_ERROR', message: 'invalid insight patch' } })
        return
      }
      if (err instanceof AdminServiceError) {
        res.status(err.status).json({ error: { code: err.code, message: err.message } })
        return
      }
      next(err)
    }
  })

  router.delete('/insights/:id', async (req, res, next) => {
    try {
      const id = Number.parseInt(String(req.params.id), 10)
      if (!Number.isInteger(id)) throw new AdminServiceError(400, 'VALIDATION_ERROR', 'invalid id')
      res.json(await getContainer().insights.remove(id))
    } catch (err) {
      if (err instanceof AdminServiceError) {
        res.status(err.status).json({ error: { code: err.code, message: err.message } })
        return
      }
      next(err)
    }
  })

  // ---- Sources CRUD（V0.14 #4：sources 结束 seed-only）----

  router.get('/sources', async (_req, res, next) => {
    try {
      res.json(await getContainer().sources.list())
    } catch (err) {
      next(err)
    }
  })

  router.post('/sources', async (req, res, next) => {
    try {
      res.status(201).json(await getContainer().sources.create(SourceBodySchema.parse(req.body)))
    } catch (err) {
      if (err instanceof ZodError) {
        res
          .status(400)
          .json({ error: { code: 'VALIDATION_ERROR', message: 'invalid source body' } })
        return
      }
      mapServiceError(res, err, next)
    }
  })

  router.patch('/sources/:id', async (req, res, next) => {
    try {
      const id = Number.parseInt(String(req.params.id), 10)
      if (!Number.isInteger(id)) throw new AdminServiceError(400, 'VALIDATION_ERROR', 'invalid id')
      res.json(await getContainer().sources.update(id, SourcePatchSchema.parse(req.body)))
    } catch (err) {
      if (err instanceof ZodError) {
        res
          .status(400)
          .json({ error: { code: 'VALIDATION_ERROR', message: 'invalid source patch' } })
        return
      }
      mapServiceError(res, err, next)
    }
  })

  router.delete('/sources/:id', async (req, res, next) => {
    try {
      const id = Number.parseInt(String(req.params.id), 10)
      if (!Number.isInteger(id)) throw new AdminServiceError(400, 'VALIDATION_ERROR', 'invalid id')
      res.json(await getContainer().sources.remove(id))
    } catch (err) {
      mapServiceError(res, err, next)
    }
  })

  return router
}

function mapServiceError(res: Response, err: unknown, next: (e: unknown) => void): void {
  if (err instanceof AdminServiceError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } })
    return
  }
  if (err instanceof Error) {
    const status = err.message.includes('not found') ? 404 : 409
    res
      .status(status)
      .json({ error: { code: status === 404 ? 'NOT_FOUND' : 'CONFLICT', message: err.message } })
    return
  }
  next(err)
}
