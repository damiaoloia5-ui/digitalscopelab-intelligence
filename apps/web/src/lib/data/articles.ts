import type { PrismaClient } from '@dsl-intelligence/database'
import { getPrisma } from '../prisma'

export type SortKey = 'importance' | 'recent'

/** 重要度解读（Article.signals.importance，heuristic-v2 结构；服务端写入） */
export interface ImportanceFactor {
  key: string
  detail: string
  contribution: number
}

export interface ImportanceBreakdown {
  modelVersion: string
  score: number
  confidence: number | null
  factors: ImportanceFactor[]
  reason: string | null
  evaluatedAt: string
  aiAssessed: boolean
}

/** signals Json 字段的安全解析：结构不符即视为无解读（诚实缺省） */
export function parseImportance(raw: unknown): ImportanceBreakdown | null {
  if (typeof raw !== 'object' || raw === null) return null
  const importance = (raw as { importance?: unknown }).importance
  if (typeof importance !== 'object' || importance === null) return null
  const value = importance as Record<string, unknown>
  if (
    typeof value.modelVersion !== 'string' ||
    typeof value.score !== 'number' ||
    !Array.isArray(value.factors)
  ) {
    return null
  }
  const factors: ImportanceFactor[] = value.factors
    .filter(
      (factor): factor is Record<string, unknown> => typeof factor === 'object' && factor !== null,
    )
    .filter(
      (factor) =>
        typeof factor.key === 'string' &&
        typeof factor.detail === 'string' &&
        typeof factor.contribution === 'number',
    )
    .map((factor) => ({
      key: factor.key as string,
      detail: factor.detail as string,
      contribution: factor.contribution as number,
    }))
  return {
    modelVersion: value.modelVersion,
    score: value.score,
    confidence: typeof value.confidence === 'number' ? value.confidence : null,
    factors,
    reason: typeof value.reason === 'string' ? value.reason : null,
    evaluatedAt: typeof value.evaluatedAt === 'string' ? value.evaluatedAt : '',
    aiAssessed: value.aiAssessed === true,
  }
}

export interface SignalListItem {
  id: number
  title: string
  url: string
  language: string
  publishedAt: Date
  importanceScore: number | null
  importance: ImportanceBreakdown | null
  summaryShort: string | null
  clusterKey: string | null
  source: { code: string; name: string; tier: string; homeUrl: string }
  category: { slug: string; nameZh: string; nameEn: string } | null
  tags: string[]
}

export interface BriefDetail extends SignalListItem {
  author: string | null
  topImageUrl: string | null
  fetchedAt: Date
}

export interface ListResult {
  items: SignalListItem[]
  total: number
  page: number
  pageSize: number
}

const PAGE_SIZE = 20

/** 公开字段白名单：contentExtract 永不出现（版权红线，TECH §8.7）。 */
const listSelect = {
  id: true,
  title: true,
  url: true,
  language: true,
  publishedAt: true,
  importanceScore: true,
  summaryShort: true,
  clusterKey: true,
  author: true,
  topImageUrl: true,
  fetchedAt: true,
  signals: true,
  source: { select: { code: true, name: true, tier: true, homeUrl: true } },
  category: { select: { slug: true, nameZh: true, nameEn: true } },
  articleTags: { select: { tag: { select: { slug: true } } } },
} as const

type Row = {
  id: number
  title: string
  url: string
  language: string
  publishedAt: Date
  importanceScore: number | null
  summaryShort: string | null
  clusterKey: string | null
  author: string | null
  topImageUrl: string | null
  fetchedAt: Date
  signals: unknown
  source: { code: string; name: string; tier: string; homeUrl: string }
  category: { slug: string; nameZh: string; nameEn: string } | null
  articleTags: Array<{ tag: { slug: string } }>
}

function toListItem(row: Row): BriefDetail {
  const { articleTags, signals, ...rest } = row
  return {
    ...rest,
    importance: parseImportance(signals),
    tags: articleTags.map((at) => at.tag.slug),
  }
}

export interface SignalFilters {
  categoryId?: number
  tagId?: number
  page?: number
  pageSize?: number
  sort?: SortKey
}

export async function listPublishedSignals(filters: SignalFilters = {}): Promise<ListResult> {
  const prisma: PrismaClient = getPrisma()
  const page = Math.max(1, filters.page ?? 1)
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? PAGE_SIZE))
  const where = {
    status: 'PUBLISHED' as const,
    ...(filters.categoryId !== undefined ? { categoryId: filters.categoryId } : {}),
    ...(filters.tagId !== undefined ? { articleTags: { some: { tagId: filters.tagId } } } : {}),
  }
  const orderBy =
    filters.sort === 'recent'
      ? [{ publishedAt: 'desc' as const }]
      : [{ importanceScore: 'desc' as const }, { publishedAt: 'desc' as const }]

  const [total, rows] = await prisma.$transaction([
    prisma.article.count({ where }),
    prisma.article.findMany({
      where,
      select: listSelect,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ])
  return { items: rows.map(toListItem), total, page, pageSize }
}

export async function getBriefById(id: number): Promise<BriefDetail | null> {
  const prisma: PrismaClient = getPrisma()
  const row = await prisma.article.findFirst({
    where: { id, status: 'PUBLISHED' },
    select: listSelect,
  })
  return row ? toListItem(row) : null
}

export async function listClusterMates(clusterKey: string, excludeId: number, limit = 5) {
  const prisma: PrismaClient = getPrisma()
  const rows = await prisma.article.findMany({
    where: { clusterKey, status: 'PUBLISHED', id: { not: excludeId } },
    select: listSelect,
    orderBy: { publishedAt: 'desc' },
    take: limit,
  })
  return rows.map(toListItem)
}

export async function listRecentSignals(limit = 8): Promise<SignalListItem[]> {
  const prisma: PrismaClient = getPrisma()
  const rows = await prisma.article.findMany({
    where: { status: 'PUBLISHED' },
    select: listSelect,
    orderBy: [{ publishedAt: 'desc' }],
    take: limit,
  })
  return rows.map(toListItem)
}

/* ---------------- Phase 6.6.4：上下文与来源层 ---------------- */

export interface SourceContext {
  code: string
  name: string
  tier: string
  homeUrl: string
  language: string
  publishedCount: number
  latest: { id: number; title: string; publishedAt: Date } | null
  categories: Array<{ slug: string; nameZh: string; nameEn: string; count: number }>
}

/** 来源上下文（I5）：真实 Source 字段 + 已发布计数 + 分类分布（无信誉假数据） */
export async function getSourceContext(code: string): Promise<SourceContext | null> {
  const prisma: PrismaClient = getPrisma()
  const source = await prisma.source.findUnique({
    where: { code },
    select: {
      code: true,
      name: true,
      tier: true,
      homeUrl: true,
      language: true,
      articles: {
        where: { status: 'PUBLISHED' },
        select: { id: true, title: true, publishedAt: true, categoryId: true },
        orderBy: { publishedAt: 'desc' },
        take: 200,
      },
    },
  })
  if (!source) return null

  const categories = await prisma.category.findMany({
    select: { id: true, slug: true, nameZh: true, nameEn: true },
  })
  const categoryById = new Map(categories.map((c) => [c.id, c]))
  const categoryCount = new Map<number, number>()
  for (const article of source.articles) {
    if (article.categoryId === null) continue
    categoryCount.set(article.categoryId, (categoryCount.get(article.categoryId) ?? 0) + 1)
  }

  return {
    code: source.code,
    name: source.name,
    tier: source.tier,
    homeUrl: source.homeUrl,
    language: source.language,
    publishedCount: source.articles.length,
    latest: source.articles[0]
      ? {
          id: source.articles[0].id,
          title: source.articles[0].title,
          publishedAt: source.articles[0].publishedAt,
        }
      : null,
    categories: [...categoryCount.entries()]
      .map(([id, count]) => {
        const category = categoryById.get(id)
        return category ? { ...category, count } : null
      })
      .filter((c): c is NonNullable<typeof c> => c !== null)
      .sort((a, b) => b.count - a.count),
  }
}

/** 最近采集时间（I1 SYSTEM rail）：已发布文章 fetchedAt 最大值 */
export async function latestIngestAt(): Promise<Date | null> {
  const prisma: PrismaClient = getPrisma()
  const agg = await prisma.article.aggregate({
    where: { status: 'PUBLISHED' },
    _max: { fetchedAt: true },
  })
  return agg._max.fetchedAt
}

/** 同分类近期信号（I10 继续追踪）：排除自身，按时间倒序 */
export async function listRecentByCategory(
  categoryId: number,
  excludeId: number,
  limit = 5,
): Promise<SignalListItem[]> {
  const prisma: PrismaClient = getPrisma()
  const rows = await prisma.article.findMany({
    where: { status: 'PUBLISHED', categoryId, id: { not: excludeId } },
    select: listSelect,
    orderBy: { publishedAt: 'desc' },
    take: limit,
  })
  return rows.map(toListItem)
}

/** 同分类（slug 口径）：供 category 页与 signal detail 使用 */
export async function listRecentByCategorySlug(
  slug: string,
  excludeId: number,
  limit = 5,
): Promise<SignalListItem[]> {
  const prisma: PrismaClient = getPrisma()
  const rows = await prisma.article.findMany({
    where: {
      status: 'PUBLISHED',
      id: { not: excludeId },
      category: { slug },
    },
    select: listSelect,
    orderBy: { publishedAt: 'desc' },
    take: limit,
  })
  return rows.map(toListItem)
}

export async function hotTags(limit = 12) {
  const prisma: PrismaClient = getPrisma()
  return prisma.tag.findMany({
    where: { useCount: { gt: 0 } },
    select: { slug: true, name: true, useCount: true },
    orderBy: { useCount: 'desc' },
    take: limit,
  })
}

export async function listCategories() {
  const prisma: PrismaClient = getPrisma()
  return prisma.category.findMany({
    where: { isActive: true },
    select: {
      id: true,
      slug: true,
      nameZh: true,
      nameEn: true,
      descriptionZh: true,
      descriptionEn: true,
      sortOrder: true,
    },
    orderBy: { sortOrder: 'asc' },
  })
}

export async function listSources() {
  const prisma: PrismaClient = getPrisma()
  return prisma.source.findMany({
    where: { isActive: true },
    select: { id: true, code: true, name: true, tier: true },
    orderBy: [{ tier: 'asc' }, { name: 'asc' }],
  })
}
