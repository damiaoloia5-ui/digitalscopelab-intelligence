import type { PrismaClient, SourceTier } from '@dsl-intelligence/database'
import type {
  CreateArticleInput,
  ExistingArticleLite,
  IngestRepository,
  SourceDue,
} from './ingest.repository'

interface SourceRow {
  id: number
  code: string
  feedUrl: string | null
  tier: SourceTier
  language: string
  defaultCategoryId: number | null
  fetchConfig: unknown
  lastFetchedAt: Date | null
}

interface FetchConfig {
  intervalMinutes?: number
  maxItems?: number
}

function toSourceDue(row: SourceRow): SourceDue {
  const cfg = (row.fetchConfig ?? {}) as FetchConfig
  return {
    id: row.id,
    code: row.code,
    feedUrl: row.feedUrl ?? '',
    tier: row.tier,
    language: row.language,
    defaultCategoryId: row.defaultCategoryId,
    intervalMinutes: cfg.intervalMinutes ?? 30,
    maxItems: Math.min(cfg.maxItems ?? 20, 50),
    lastFetchedAt: row.lastFetchedAt,
  }
}

export class PrismaIngestRepository implements IngestRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listDueSources(now: Date): Promise<SourceDue[]> {
    const rows = await this.prisma.source.findMany({
      where: { isActive: true, type: 'RSS', feedUrl: { not: null } },
      select: {
        id: true,
        code: true,
        feedUrl: true,
        tier: true,
        language: true,
        defaultCategoryId: true,
        fetchConfig: true,
        lastFetchedAt: true,
      },
    })
    return rows.map(toSourceDue).filter((s) => {
      if (!s.lastFetchedAt) return true
      return now.getTime() - s.lastFetchedAt.getTime() >= s.intervalMinutes * 60_000
    })
  }

  async findArticleIdByUrlHash(urlHash: string): Promise<number | null> {
    const row = await this.prisma.article.findUnique({ where: { urlHash }, select: { id: true } })
    return row?.id ?? null
  }

  async listRecentTitles(hours: number, now: Date): Promise<ExistingArticleLite[]> {
    return this.prisma.article.findMany({
      where: { fetchedAt: { gte: new Date(now.getTime() - hours * 3_600_000) } },
      select: { id: true, title: true, clusterKey: true },
      take: 2000,
      orderBy: { fetchedAt: 'desc' },
    })
  }

  async createArticle(input: CreateArticleInput): Promise<number> {
    const article = await this.prisma.article.create({
      data: {
        sourceId: input.sourceId,
        url: input.url,
        urlHash: input.urlHash,
        clusterKey: input.clusterKey,
        title: input.title,
        language: input.language,
        author: input.author,
        publishedAt: input.publishedAt,
        categoryId: input.categoryId,
        contentExtract: input.contentExtract,
        topImageUrl: input.topImageUrl,
        status: 'INGESTED',
      },
      select: { id: true },
    })
    return article.id
  }

  async updateSourceFetchStatus(
    sourceId: number,
    status: 'OK' | 'PARTIAL' | 'FAILED',
    at: Date,
  ): Promise<void> {
    await this.prisma.source.update({
      where: { id: sourceId },
      data: { lastFetchedAt: at, lastStatus: status },
    })
  }
}
