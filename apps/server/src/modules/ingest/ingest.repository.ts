import type { SourceTier } from '@dsl-intelligence/database'

export interface SourceDue {
  id: number
  code: string
  feedUrl: string
  tier: SourceTier
  language: string
  defaultCategoryId: number | null
  intervalMinutes: number
  maxItems: number
  lastFetchedAt: Date | null
  /** INTEL-SOURCE-HEALTH：连续失败次数（驱动指数退避熔断） */
  consecutiveFailures: number
  /** W1-C3 频道过滤：命中条目类目的跳过词（小写子串匹配） */
  skipCategories?: string[]
  /** W1-C3 频道过滤：标题跳过正则（仓储层编译，服务层只消费） */
  skipTitleMatchers?: RegExp[]
}

export interface ExistingArticleLite {
  id: number
  title: string
  clusterKey: string | null
}

export interface CreateArticleInput {
  sourceId: number
  url: string
  urlHash: string
  clusterKey: string | null
  title: string
  language: string
  author: string | null
  publishedAt: Date
  categoryId: number | null
  contentExtract: string
  topImageUrl: string | null
}

/** ingest 仓储接口（服务层依赖抽象，测试用内存实现——无数据库也能跑单测）。 */
export interface IngestRepository {
  listDueSources(now: Date): Promise<SourceDue[]>
  findArticleIdByUrlHash(urlHash: string): Promise<number | null>
  listRecentTitles(hours: number, now: Date): Promise<ExistingArticleLite[]>
  /** 当日已入库篇数（每日入库限流用；since=当日零点，与 AI 预算日界一致） */
  countCreatedSince(since: Date): Promise<number>
  createArticle(input: CreateArticleInput): Promise<number>
  updateSourceFetchStatus(
    sourceId: number,
    status: 'OK' | 'PARTIAL' | 'FAILED',
    at: Date,
    errorMessage?: string,
  ): Promise<void>
}
