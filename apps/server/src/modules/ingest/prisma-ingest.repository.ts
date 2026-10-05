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
  consecutiveFailures: number
}

interface FetchConfig {
  intervalMinutes?: number
  maxItems?: number
  /** W1-C3 频道过滤（运营经 Admin 配置；schema 层已校验正则可编译） */
  skipCategories?: string[]
  skipTitlePatterns?: string[]
}

/** W1-C3 防御性上限（schema 层为主，此处兜底脏数据）：条数 ≤32、长度 ≤64 */
const SKIP_LIST_MAX = 32
const SKIP_TERM_MAX = 64

function compileSkipMatchers(patterns: unknown): RegExp[] {
  if (!Array.isArray(patterns)) return []
  const matchers: RegExp[] = []
  for (const raw of patterns.slice(0, SKIP_LIST_MAX)) {
    if (typeof raw !== 'string' || raw.length === 0 || raw.length > SKIP_TERM_MAX) continue
    try {
      matchers.push(new RegExp(raw, 'i'))
    } catch {
      // 脏正则不阻断采集（schema 层本应拦截）；跳过并继续
    }
  }
  return matchers
}

/** INTEL-SOURCE-HEALTH：指数退避上限（2^5=32 倍基础间隔 ≈ 30min→16h，封顶防风暴） */
const FUSE_BACKOFF_SHIFT_CAP = 5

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
    consecutiveFailures: row.consecutiveFailures,
    skipCategories: Array.isArray(cfg.skipCategories)
      ? cfg.skipCategories
          .filter((t): t is string => typeof t === 'string' && t.length > 0)
          .slice(0, SKIP_LIST_MAX)
          .map((t) => t.slice(0, SKIP_TERM_MAX).toLowerCase())
      : undefined,
    skipTitleMatchers: compileSkipMatchers(cfg.skipTitlePatterns),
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
        consecutiveFailures: true,
      },
    })
    return rows.map(toSourceDue).filter((s) => {
      if (!s.lastFetchedAt) return true
      // 熔断退避：连续失败后下次检查时间 = 基础间隔 × 2^min(失败数,5)——
      // 失败越多重试越稀（30min 基线下 1 次=1h、3 次=4h、5+ 次=16h），无无限重试风暴
      const backoffShift = Math.min(s.consecutiveFailures, FUSE_BACKOFF_SHIFT_CAP)
      const effectiveInterval = s.intervalMinutes * 2 ** backoffShift
      return now.getTime() - s.lastFetchedAt.getTime() >= effectiveInterval * 60_000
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

  async countCreatedSince(since: Date): Promise<number> {
    // Article 以 fetchedAt 为入库时间（无 createdAt 列）
    return this.prisma.article.count({ where: { fetchedAt: { gte: since } } })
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
    errorMessage?: string,
  ): Promise<void> {
    // INTEL-SOURCE-HEALTH：连续失败计数 + 最近错误消息——OK 清零重置，失败累加（驱动退避）
    await this.prisma.source.update({
      where: { id: sourceId },
      data: {
        lastFetchedAt: at,
        lastStatus: status,
        consecutiveFailures: status === 'FAILED' ? { increment: 1 } : 0,
        lastError: status === 'FAILED' ? (errorMessage ?? 'fetch failed').slice(0, 512) : null,
      },
    })
  }
}
