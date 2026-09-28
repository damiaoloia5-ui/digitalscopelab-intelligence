/**
 * 数据库门控集成测试：完整流水线（fixtures 抓取 → 富化(FakeProvider)
 * → 审核 → 发布）+ service token 路由。
 * 无 DSL_TEST_DATABASE_URL 时自动跳过（CI 无数据库也能全绿）。
 * 本地运行：
 *   DSL_TEST_DATABASE_URL=mysql://dsl_int_server:dev-int-server@127.0.0.1:3316/dsl_intelligence_test
 * （测试库独立于开发库，测试间自清理。）
 */
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { PrismaClient } from '@dsl-intelligence/database'

const DB_URL = process.env.DSL_TEST_DATABASE_URL
const rssXml = readFileSync(
  new URL('../ingest/__fixtures__/rss.sample.xml', import.meta.url),
  'utf8',
)

describe.skipIf(!DB_URL)('integration: pipeline + admin (real MySQL)', () => {
  let prisma: PrismaClient
  let app: Express
  const serviceToken = 'test-service-token'

  beforeAll(async () => {
    process.env.DATABASE_URL = DB_URL
    process.env.INTELLIGENCE_SERVICE_TOKEN = serviceToken
    const { resetEnvCache } = await import('../../config/env')
    const { disconnectPrisma } = await import('../../lib/prisma')
    await disconnectPrisma()
    resetEnvCache()

    // 需要容器使用 fixtures 抓取与 FakeProvider —— 通过模块级注入点替换
    const containerModule = await import('../../container')
    const { IngestService } = await import('../../modules/ingest/ingest.service')
    const { PrismaIngestRepository } = await import('../../modules/ingest/prisma-ingest.repository')
    const { EnrichService } = await import('../../modules/enrich/enrich.service')
    const { PrismaEnrichRepository } = await import('../../modules/enrich/prisma-enrich.repository')
    const { TokenBudget } = await import('../../ai/budget')
    const { FakeAiProvider } = await import('../../ai/fake.provider')

    prisma = new PrismaClient()
    // 清理旧测试数据
    await prisma.article.deleteMany()
    await prisma.aiAnalysis.deleteMany()
    await prisma.source.deleteMany({ where: { code: { startsWith: 'it-fixture' } } })

    await prisma.source.create({
      data: {
        code: 'it-fixture',
        name: 'IT Fixture',
        homeUrl: 'https://fixture.example.com/',
        feedUrl: 'https://fixture.example.com/feed',
        type: 'RSS',
        tier: 'T1',
        language: 'en',
        fetchConfig: { intervalMinutes: 1, maxItems: 50 },
      },
    })

    const ingest = new IngestService({
      repo: new PrismaIngestRepository(prisma),
      fetchXml: async () => rssXml,
      fetchOptions: { timeoutMs: 1000, maxBytes: 1000, userAgent: 'test' },
    })
    const enrichRepo = new PrismaEnrichRepository(prisma)
    const enrich = new EnrichService({
      repo: enrichRepo,
      // INTEL-STALE-TEST 根因修复：M1 期 respond 只覆盖 classify/entities/summary 三分支，
      // M3 加入 IMPACT 步后未更新——IMPACT 走进 summary 兜底分支，schema 校验失败，
      // enriched=0。现补 impact 分支（匹配 buildImpactPrompt 的 user 文案）。
      provider: new FakeAiProvider((req) => {
        if (req.user.includes('classify'))
          return { category: { slug: 'ai', confidence: 0.9 }, tags: ['llm'], language: 'en' }
        if (req.user.includes('extract-entities'))
          return { entities: [{ name: 'OpenAI', type: 'COMPANY' as const, relevance: 0.9 }] }
        if (req.user.includes('impact'))
          return {
            industry: '生成式 AI 竞争加剧，推理成本持续下降，平台化整合加速。',
            developer: '开发者应关注模型选型成本曲线与供应商锁定风险。',
            futureWatch: '多模态代理工作流标准化。',
            confidence: 0.85,
          }
        return { summary: '这是一段用于集成测试的足够长的中文摘要内容。', keyPoints: [] }
      }),
      budget: new TokenBudget(1_000_000, {
        tokensUsedToday: () => enrichRepo.tokensUsedToday(new Date()),
      }),
      batchLimit: 10,
    })

    // 替换容器单例
    const { AdminService } = await import('../../modules/admin/admin.service')
    const realContainer = containerModule.getContainer()
    ;(realContainer as unknown as { ingest: unknown }).ingest = ingest
    ;(realContainer as unknown as { enrich: unknown }).enrich = enrich
    realContainer.admin = new AdminService(prisma)

    const { createApp } = await import('../../app')
    app = createApp()
  })

  afterAll(async () => {
    if (prisma) {
      await prisma.article.deleteMany()
      await prisma.aiAnalysis.deleteMany()
      await prisma.source.deleteMany({ where: { code: { startsWith: 'it-fixture' } } })
      await prisma.$disconnect()
    }
  })

  it('FETCH → ENRICH → 审核 → 发布 全链路', async () => {
    // 1. FETCH
    const fetchRes = await request(app)
      .post('/api/v1/admin/intelligence/jobs/FETCH/trigger')
      .set('x-service-token', serviceToken)
      .expect(200)
    expect(fetchRes.body.skipped).toBe(false)
    expect(fetchRes.body.stats.created).toBe(3)

    // 2. ENRICH（FakeProvider）
    const enrichRes = await request(app)
      .post('/api/v1/admin/intelligence/jobs/ENRICH/trigger')
      .set('x-service-token', serviceToken)
      .expect(200)
    expect(enrichRes.body.stats.enriched).toBe(3)

    // 3. 审核队列
    const queue = await request(app)
      .get('/api/v1/admin/intelligence/articles?status=ENRICHED')
      .set('x-service-token', serviceToken)
      .expect(200)
    expect(queue.body.total).toBe(3)
    const first = queue.body.items[0]
    expect(first.summaryShort).toBeTruthy()
    expect(first).not.toHaveProperty('contentExtract') // 字段级白名单

    // 4. 发布一条 + 拒绝一条
    const publish = await request(app)
      .post(`/api/v1/admin/intelligence/articles/${first.id}/moderate`)
      .set('x-service-token', serviceToken)
      .send({ action: 'PUBLISH' })
      .expect(200)
    expect(publish.body.status).toBe('PUBLISHED')

    const second = queue.body.items[1]
    await request(app)
      .post(`/api/v1/admin/intelligence/articles/${second.id}/moderate`)
      .set('x-service-token', serviceToken)
      .send({ action: 'REJECT', reason: 'integration test' })
      .expect(200)

    // 5. 状态机约束：INGESTED 不能直接发布
    const third = queue.body.items[2]
    await request(app)
      .post(`/api/v1/admin/intelligence/articles/${third.id}/moderate`)
      .set('x-service-token', serviceToken)
      .send({ action: 'ARCHIVE' })
      .expect(409)

    // 6. 总览
    const overview = await request(app)
      .get('/api/v1/admin/intelligence/overview')
      .set('x-service-token', serviceToken)
      .expect(200)
    expect(overview.body.articles.PUBLISHED).toBe(1)
    expect(overview.body.articles.REJECTED).toBe(1)
  })

  it('无 token 访问管理面被拒绝', async () => {
    await request(app).get('/api/v1/admin/intelligence/overview').expect(401)
    await request(app)
      .get('/api/v1/admin/intelligence/overview')
      .set('x-service-token', 'wrong-token')
      .expect(401)
  })
})
