import type { PrismaClient } from '@dsl-intelligence/database'
import { getPrisma } from '../prisma'
import type { SignalListItem } from './articles'

export interface SearchHitArticle {
  id: number
  title: string
  summaryShort: string | null
  publishedAt: Date
  score: number
  importanceScore: number | null
  source: { name: string; tier: string }
  category: { nameZh: string | null; nameEn: string | null }
}

export interface SearchResponse {
  query: string
  page: number
  pageSize: number
  total: number
  articles: SearchHitArticle[]
  entities: Array<{ id: number; type: string; name: string }>
  /** 回显生效的组合过滤器（前端据此呈现已选条件） */
  filters?: { category?: string; source?: string; since?: string }
}

const PAGE_SIZE = 20

/** INTEL-SEARCH-FILTERS（DoD#4）：组合过滤维度——全部可选，语义与公开列表页一致 */
export interface SearchFilters {
  /** 分类 slug（如 ai、devtools） */
  category?: string
  /** 来源 code（如 hn、github-blog） */
  source?: string
  /** 时间窗起点（ISO；含当日），如 2026-09-01 */
  since?: string
}

/** Prisma.where 形状的过滤条件（FULLTEXT 查询外用；两类条件经 Prisma 参数化） */
function filterConditions(filters: SearchFilters) {
  const where: {
    status: 'PUBLISHED'
    publishedAt?: { gte: Date }
    category?: { slug: string }
    source?: { code: string }
  } = { status: 'PUBLISHED' }
  if (filters.since !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(filters.since)) {
    where.publishedAt = { gte: new Date(`${filters.since}T00:00:00Z`) }
  }
  if (filters.category !== undefined && filters.category.length > 0) {
    where.category = { slug: filters.category }
  }
  if (filters.source !== undefined && filters.source.length > 0) {
    where.source = { code: filters.source }
  }
  return where
}

/**
 * 全文检索：MySQL FULLTEXT（ngram，覆盖 CJK）。唯一 raw SQL 场景——
 * 用户输入仅经 ${} 标签模板参数绑定（SQL 铁律：不拼接外部输入）。
 * Phase 6.7 教训：FULLTEXT 查询不得与 JOIN 混用（MySQL 1191：优化器无法
 * 匹配 FULLTEXT 索引）——组合过滤器（分类/来源/时间窗）因此走两步法：
 * FULLTEXT 命中 id 后，第二步 Prisma findMany 同时做富化与过滤（含计数）。
 */
export async function searchArticles(
  query: string,
  page = 1,
  filters: SearchFilters = {},
): Promise<Omit<SearchResponse, 'entities' | 'filters'>> {
  const prisma: PrismaClient = getPrisma()
  const safePage = Math.max(1, page)

  // 第一步：FULLTEXT 召回候选 id（多取——过滤会收窄，取数按页大小×8 上限截断）
  const candidateRows = await prisma.$queryRaw<Array<{ id: number }>>`
    SELECT a.id
    FROM Article AS a
    WHERE a.status = 'PUBLISHED'
      AND MATCH(a.title, a.summaryShort) AGAINST (${query} IN NATURAL LANGUAGE MODE)
    ORDER BY MATCH(a.title, a.summaryShort) AGAINST (${query} IN NATURAL LANGUAGE MODE) DESC,
             a.publishedAt DESC
    LIMIT 400
  `
  const candidateIds = candidateRows.map((row) => row.id)
  if (candidateIds.length === 0) {
    return {
      query,
      page: safePage,
      pageSize: PAGE_SIZE,
      total: 0,
      articles: [],
    }
  }

  // 第二步：Prisma 富化 + 组合过滤（参数化；计总数与分页同条件）
  const conditions = filterConditions(filters)
  const filtered = await prisma.article.findMany({
    where: { ...conditions, id: { in: candidateIds } },
    select: {
      id: true,
      title: true,
      summaryShort: true,
      publishedAt: true,
      importanceScore: true,
      source: { select: { name: true, tier: true, code: true } },
      category: { select: { nameZh: true, nameEn: true, slug: true } },
    },
    orderBy: { publishedAt: 'desc' },
  })
  // 保持 FULLTEXT 相关性序（candidateIds 顺序 = score DESC）
  const byRelevance = new Map(candidateIds.map((id, index) => [id, index]))
  filtered.sort((a, b) => (byRelevance.get(a.id) ?? 0) - (byRelevance.get(b.id) ?? 0))

  const total = filtered.length
  const offset = (safePage - 1) * PAGE_SIZE
  const pageRows = filtered.slice(offset, offset + PAGE_SIZE)

  return {
    query,
    page: safePage,
    pageSize: PAGE_SIZE,
    total,
    articles: pageRows.map((row) => ({
      id: row.id,
      title: row.title,
      summaryShort: row.summaryShort,
      publishedAt: row.publishedAt,
      score: 0,
      importanceScore: row.importanceScore,
      source: { name: row.source.name, tier: row.source.tier },
      category: { nameZh: row.category?.nameZh ?? null, nameEn: row.category?.nameEn ?? null },
    })),
  }
}

export async function searchAll(
  query: string,
  page = 1,
  filters: SearchFilters = {},
): Promise<SearchResponse> {
  const [articles, entities] = await Promise.all([
    searchArticles(query, page, filters),
    (async () => {
      const prisma: PrismaClient = getPrisma()
      return prisma.entity.findMany({
        where: { name: { contains: query } },
        select: { id: true, type: true, name: true },
        take: 8,
      })
    })(),
  ])
  return { ...articles, entities, filters }
}

export type { SignalListItem }
