import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { SourceDue } from './ingest.repository'
import type { IngestRepository, CreateArticleInput } from './ingest.repository'
import { IngestService } from './ingest.service'

const rssXml = readFileSync(new URL('./__fixtures__/rss.sample.xml', import.meta.url), 'utf8')

class MemoryIngestRepository implements IngestRepository {
  sources: SourceDue[] = []
  articles: Array<CreateArticleInput & { id: number }> = []
  private urlHashes = new Map<string, number>()
  private seq = 0

  async listDueSources() {
    return this.sources
  }
  async findArticleIdByUrlHash(urlHash: string) {
    return this.urlHashes.get(urlHash) ?? null
  }
  async listRecentTitles() {
    return this.articles.map((a) => ({ id: a.id, title: a.title, clusterKey: a.clusterKey }))
  }
  // 每日限流：countCreatedSince 由 createArticle 自动满足（全量即当日全量）
  async countCreatedSince() {
    return this.articles.length
  }
  async createArticle(input: CreateArticleInput) {
    const id = ++this.seq
    this.articles.push({ ...input, id })
    this.urlHashes.set(input.urlHash, id)
    return id
  }
  async updateSourceFetchStatus() {}

  // INTEL-SOURCE-HEALTH：内存实现同步追踪失败计数（真实仓储的 increment 语义）
  sourceStatus = new Map<
    number,
    { status: string; consecutiveFailures: number; lastError?: string }
  >()
}

function makeSource(overrides: Partial<SourceDue> = {}): SourceDue {
  return {
    id: 1,
    code: 'fixture',
    feedUrl: 'https://fixture.example.com/feed',
    tier: 'T1',
    language: 'en',
    defaultCategoryId: 7,
    intervalMinutes: 30,
    maxItems: 50,
    lastFetchedAt: null,
    consecutiveFailures: 0,
    ...overrides,
  }
}

function makeService(repo: MemoryIngestRepository, fetchXml: (url: string) => Promise<string>) {
  return new IngestService({
    repo,
    fetchXml,
    fetchOptions: { timeoutMs: 1000, maxBytes: 1000, userAgent: 'test' },
    now: () => new Date('2026-09-07T12:00:00Z'),
  })
}

describe('IngestService.runFetch', () => {
  it('fixture 抓取 → 归一化 → 去重 → 落库 INGESTED', async () => {
    const repo = new MemoryIngestRepository()
    repo.sources = [makeSource()]
    const stats = await makeService(repo, async () => rssXml).runFetch()

    expect(stats.sourcesFetched).toBe(1)
    expect(stats.created).toBe(3)
    expect(repo.articles.every((a) => a.contentExtract !== undefined)).toBe(true)
    expect(repo.articles[0]!.clusterKey).toMatch(/^[0-9a-f]{16}$/)
  })

  it('第二次抓取同 feed：全部判定为重复，零新增（dedup 先于 AI，避免重复成本）', async () => {
    const repo = new MemoryIngestRepository()
    repo.sources = [makeSource()]
    const service = makeService(repo, async () => rssXml)
    await service.runFetch()
    const stats2 = await service.runFetch()
    expect(stats2.created).toBe(0)
    expect(stats2.duplicated).toBe(3)
  })

  it('近似重复（同事件多源）照常入库且归入既有簇（Phase 6.5.3：原始 Article 永远保留）', async () => {
    const repo = new MemoryIngestRepository()
    repo.sources = [makeSource()]
    // 第二个源报道相同事件：标题近似（一词之差），URL 不同（换路径前缀）
    const nearDupXml = rssXml
      .replace(
        'New compiler design beats &amp; old approaches',
        'New compiler design beats &amp; older approaches',
      )
      .replaceAll('/posts/', '/mirror/posts/')
    const service = makeService(repo, async (url) => (url.endsWith('/b') ? nearDupXml : rssXml))
    await service.runFetch()
    const firstRun = repo.articles.length
    expect(firstRun).toBeGreaterThan(0)
    const firstKeys = new Set(repo.articles.map((a) => a.clusterKey))
    repo.sources = [
      makeSource({ id: 2, code: 'fixture-2', feedUrl: 'https://fixture.example.com/b' }),
    ]
    const stats2 = await service.runFetch()
    // 第 1 条标题一词之差、第 2/3 条标题完全相同：三条均为近重复（Jaccard≥0.66）
    expect(stats2.nearDuplicated).toBeGreaterThanOrEqual(1)
    // 不再丢弃：全部入库（created 计数含近重复）
    expect(stats2.created).toBeGreaterThanOrEqual(stats2.nearDuplicated)
    expect(repo.articles.length).toBe(firstRun + stats2.created)
    // 近重复条目沿用第一轮簇键（跨源同簇 → Event 多源确认才可能成立）
    const secondRunKeys = repo.articles.slice(firstRun).map((a) => a.clusterKey)
    for (const key of secondRunKeys) expect(firstKeys.has(key)).toBe(true)
  })

  it('抓取失败计 sourcesFailed，不中断其他源', async () => {
    const repo = new MemoryIngestRepository()
    repo.sources = [
      makeSource({ id: 1, feedUrl: 'https://a.example.com/feed' }),
      makeSource({ id: 2, code: 'f2', feedUrl: 'https://b.example.com/feed' }),
    ]
    const stats = await makeService(repo, async (url) => {
      if (url.startsWith('https://a.')) throw new Error('boom')
      return rssXml
    }).runFetch()
    expect(stats.sourcesFailed).toBe(1)
    expect(stats.sourcesFetched).toBe(1)
    expect(stats.created).toBe(3)
  })

  it('每日入库限流：额度用尽后跳过新条目且不误报失败（2026-10-03 进水量匹配加工能力）', async () => {
    const repo = new MemoryIngestRepository()
    repo.sources = [makeSource()]
    const limited = new IngestService({
      repo,
      fetchXml: async () => rssXml,
      fetchOptions: { timeoutMs: 1000, maxBytes: 1000, userAgent: 'test' },
      now: () => new Date('2026-09-07T12:00:00Z'),
      dailyCreateLimit: 2,
    })
    const stats = await limited.runFetch()

    // fixture 有 3 条新条目，额度 2 → 只入库 2，剩 1 条计 throttled
    expect(stats.created).toBe(2)
    expect(stats.throttled).toBe(1)
    expect(stats.sourcesFailed).toBe(0)
    expect(repo.articles).toHaveLength(2)

    // 第二轮：全部条目要么已入库（dup）要么被限流（throttled），零新增
    const second = await limited.runFetch()
    expect(second.created).toBe(0)
    expect(second.throttled).toBe(1)
    expect(second.duplicated).toBe(2)
  })

  it('dailyCreateLimit=0（默认）不限流，行为与旧版一致', async () => {
    const repo = new MemoryIngestRepository()
    repo.sources = [makeSource()]
    const stats = await makeService(repo, async () => rssXml).runFetch()
    expect(stats.throttled).toBe(0)
    expect(stats.created).toBe(3)
  })
})

describe('IngestService.runFetch · W1-C3 源级频道过滤', () => {
  it('skipTitleMatchers 命中的条目不入库（计入 filtered，不算 duplicated）', async () => {
    const repo = new MemoryIngestRepository()
    repo.sources = [makeSource({ skipTitleMatchers: [/inference cost/i] })]
    const stats = await makeService(repo, async () => rssXml).runFetch()
    expect(stats.filtered).toBe(1)
    expect(stats.created).toBe(2)
    expect(stats.duplicated).toBe(0)
    expect(repo.articles.map((a) => a.title)).not.toContain('ML inference cost drops again')
  })

  it('skipCategories 子串匹配 RSS 类目（大小写不敏感）', async () => {
    const xml = rssXml.replace(
      '</item>',
      '\n      <category>Wildlife &amp; Nature</category>\n    </item>',
    )
    const repo = new MemoryIngestRepository()
    repo.sources = [makeSource({ skipCategories: ['wildlife'] })]
    const stats = await makeService(repo, async () => xml).runFetch()
    expect(stats.filtered).toBe(1)
    expect(stats.created).toBe(2)
  })

  it('过滤先于去重与限流：被滤条目不消耗每日额度；重跑仍 filtered', async () => {
    const repo = new MemoryIngestRepository()
    repo.sources = [makeSource({ skipTitleMatchers: [/compiler/i, /without pubdate/i] })]
    const service = makeService(repo, async () => rssXml)
    const first = await service.runFetch()
    expect(first.filtered).toBe(2)
    expect(first.created).toBe(1)
    const second = await service.runFetch()
    expect(second.filtered).toBe(2)
    expect(second.duplicated).toBe(1)
  })

  it('无过滤配置的源行为不变（缺省字段向后兼容）', async () => {
    const repo = new MemoryIngestRepository()
    repo.sources = [makeSource()]
    const stats = await makeService(repo, async () => rssXml).runFetch()
    expect(stats.filtered).toBe(0)
    expect(stats.created).toBe(3)
  })
})
