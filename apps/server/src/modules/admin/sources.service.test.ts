import { describe, expect, it } from 'vitest'

import { AdminServiceError } from './admin.service'
import { SourceService, SourceBodySchema } from './sources.service'

/**
 * Sources CRUD 单元契约（V0.14 #4）：RSS feedUrl 不变式、分类外键、
 * code 冲突 409、有文章源禁删 409、reliabilityScore 0–100 界。
 */

type SourceRow = {
  id: number
  code: string
  name: string
  feedUrl: string | null
  type: string
  articles: unknown[]
}

/** 内存版 prisma 替身（工厂闭包，避免 this 别名） */
function createFakePrisma() {
  const sources: SourceRow[] = [
    {
      id: 1,
      code: 'hackernews',
      name: 'HN',
      feedUrl: 'https://example.com/rss',
      type: 'RSS',
      articles: [{}, {}],
    },
    { id: 2, code: 'manual-notes', name: 'Manual', feedUrl: null, type: 'MANUAL', articles: [] },
  ]
  const categoryIds = [10]
  let seq = 100

  return {
    source: {
      findMany: async ({ select }: { select?: Record<string, unknown> } = {}) =>
        sources.map((s) => ({
          ...s,
          tier: 'T2',
          homeUrl: 'https://example.com',
          language: 'en',
          defaultCategoryId: null,
          reliabilityScore: null,
          isActive: true,
          lastFetchedAt: null,
          lastStatus: null,
          consecutiveFailures: 0,
          lastError: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          _count: select?._count ? { articles: s.articles.length } : undefined,
        })),
      findUnique: async ({ where }: { where: { id: number } }) => {
        const row = sources.find((s) => s.id === where.id)
        if (row === undefined) return null
        // 对齐真实 prisma：select 含 _count 时返回聚合计数
        return { ...row, _count: { articles: row.articles.length } }
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (sources.some((s) => s.code === data.code)) {
          const err = new Error('unique constraint') as Error & { code: string }
          err.code = 'P2002'
          throw err
        }
        const row = { id: ++seq, articles: [], ...data } as unknown as SourceRow
        sources.push(row)
        return row
      },
      update: async ({ where }: { where: { id: number } }) => {
        const row = sources.find((s) => s.id === where.id)
        if (row === undefined) {
          const err = new Error('not found') as Error & { code: string }
          err.code = 'P2025'
          throw err
        }
        return row
      },
      delete: async ({ where }: { where: { id: number } }) => {
        const index = sources.findIndex((s) => s.id === where.id)
        sources.splice(index, 1)
        return { count: 1 }
      },
    },
    category: {
      findUnique: async ({ where }: { where: { id: number } }) =>
        categoryIds.includes(where.id) ? { id: where.id } : null,
    },
  }
}

const validBody = {
  code: 'new-feed',
  name: 'New Feed',
  homeUrl: 'https://example.com',
  feedUrl: 'https://example.com/rss',
  type: 'RSS',
  tier: 'T2',
  language: 'en',
  defaultCategoryId: null,
  reliabilityScore: null,
  isActive: true,
} as const

describe('SourceService', () => {
  it('create：RSS 合法源落库；language 归一化为小写', async () => {
    const prisma = createFakePrisma()
    const service = new SourceService(prisma as never)
    const created = (await service.create(
      SourceBodySchema.parse({ ...validBody, language: 'EN' }),
    )) as { code: string; language: string }
    expect(created.code).toBe('new-feed')
    expect(created.language).toBe('en')
  })

  it('create：RSS 缺 feedUrl → 400；分类不存在 → 400；code 冲突 → 409', async () => {
    const prisma = createFakePrisma()
    const service = new SourceService(prisma as never)
    await expect(
      service.create(SourceBodySchema.parse({ ...validBody, feedUrl: null })),
    ).rejects.toMatchObject({ status: 400, code: 'SOURCE_FEED_REQUIRED' })
    await expect(
      service.create(SourceBodySchema.parse({ ...validBody, defaultCategoryId: 999 })),
    ).rejects.toMatchObject({ status: 400, code: 'CATEGORY_NOT_FOUND' })
    await expect(
      service.create(SourceBodySchema.parse({ ...validBody, code: 'hackernews' })),
    ).rejects.toMatchObject({ status: 409, code: 'SOURCE_CODE_DUPLICATE' })
  })

  it('create：MANUAL/API 源允许无 feedUrl（不参与自动抓取）', async () => {
    const prisma = createFakePrisma()
    const service = new SourceService(prisma as never)
    const created = (await service.create(
      SourceBodySchema.parse({ ...validBody, code: 'api-src', feedUrl: null, type: 'API' }),
    )) as { feedUrl: string | null }
    expect(created.feedUrl).toBeNull()
  })

  it('update：RSS 清空 feedUrl → 400；不存在 → 404；停用走 isActive', async () => {
    const prisma = createFakePrisma()
    const service = new SourceService(prisma as never)
    await expect(service.update(1, { feedUrl: null })).rejects.toMatchObject({
      status: 400,
      code: 'SOURCE_FEED_REQUIRED',
    })
    await expect(service.update(999, { isActive: false })).rejects.toMatchObject({
      status: 404,
      code: 'SOURCE_NOT_FOUND',
    })
    await expect(service.update(1, { isActive: false, tier: 'T3' })).resolves.toBeTruthy()
  })

  it('remove：有文章的源 → 409（指引停用）；零文章源可删', async () => {
    const prisma = createFakePrisma()
    const service = new SourceService(prisma as never)
    const blocked = service.remove(1)
    await expect(blocked).rejects.toBeInstanceOf(AdminServiceError)
    await expect(blocked).rejects.toMatchObject({ status: 409, code: 'SOURCE_HAS_ARTICLES' })
    await expect(service.remove(2)).resolves.toEqual({ ok: true })
  })

  it('reliabilityScore 越界（<0 / >100）在 schema 层拒绝', () => {
    expect(() => SourceBodySchema.parse({ ...validBody, reliabilityScore: 101 })).toThrow()
    expect(() => SourceBodySchema.parse({ ...validBody, reliabilityScore: -1 })).toThrow()
    expect(SourceBodySchema.parse({ ...validBody, reliabilityScore: 80 }).reliabilityScore).toBe(80)
  })

  it('code 命名约束：大写/下划线拒绝，kebab 通过', () => {
    expect(() => SourceBodySchema.parse({ ...validBody, code: 'BadCode' })).toThrow()
    expect(() => SourceBodySchema.parse({ ...validBody, code: 'under_score' })).toThrow()
    expect(SourceBodySchema.parse({ ...validBody, code: 'a-b2' }).code).toBe('a-b2')
  })
})

describe('fetchConfig · W1-C3 频道过滤配置校验', () => {
  const validBody = {
    code: 'example-rss',
    name: 'Example RSS',
    homeUrl: 'https://example.com',
    feedUrl: 'https://example.com/rss',
    type: 'RSS',
    tier: 'T2',
    language: 'en',
  }

  it('合法 fetchConfig 通过（skipCategories + 可编译 skipTitlePatterns）', () => {
    const parsed = SourceBodySchema.parse({
      ...validBody,
      fetchConfig: { skipCategories: ['wildlife'], skipTitlePatterns: ['techcrunch disrupt'] },
    })
    expect(parsed.fetchConfig?.skipCategories).toEqual(['wildlife'])
  })

  it('无效正则在 schema 层拒绝（SOURCE_FETCHCONFIG_INVALID）', () => {
    const result = SourceBodySchema.safeParse({
      ...validBody,
      fetchConfig: { skipTitlePatterns: ['([unclosed'] },
    })
    expect(result.success).toBe(false)
    expect(JSON.stringify(result.error?.issues)).toContain('SOURCE_FETCHCONFIG_INVALID')
  })

  it('未知键拒绝（strict）+ 条数/长度上限收敛', () => {
    expect(
      SourceBodySchema.safeParse({ ...validBody, fetchConfig: { unknownKey: true } }).success,
    ).toBe(false)
    expect(
      SourceBodySchema.safeParse({
        ...validBody,
        fetchConfig: { skipCategories: Array.from({ length: 33 }, () => 'x') },
      }).success,
    ).toBe(false)
    expect(
      SourceBodySchema.safeParse({
        ...validBody,
        fetchConfig: { skipCategories: ['x'.repeat(65)] },
      }).success,
    ).toBe(false)
  })

  it('null 清除 / 缺省不传均合法', () => {
    expect(SourceBodySchema.safeParse({ ...validBody, fetchConfig: null }).success).toBe(true)
    expect(SourceBodySchema.safeParse(validBody).success).toBe(true)
  })
})
