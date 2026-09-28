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
})
