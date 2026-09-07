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

  it('近似重复标题（同事件多源）被跳过', async () => {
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
    repo.sources = [
      makeSource({ id: 2, code: 'fixture-2', feedUrl: 'https://fixture.example.com/b' }),
    ]
    const stats2 = await service.runFetch()
    // 第 1 条标题一词之差、第 2/3 条标题完全相同：三条均为近重复（Jaccard≥0.66）
    expect(stats2.nearDuplicated).toBeGreaterThanOrEqual(1)
    expect(stats2.created).toBe(0)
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
