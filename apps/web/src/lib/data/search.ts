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
}

interface FullTextRow {
  id: number
  title: string
  summaryShort: string | null
  publishedAt: Date
  importanceScore: number | null
  score: number
  sourceName: string | null
  sourceTier: string | null
  categoryNameZh: string | null
  categoryNameEn: string | null
}

const PAGE_SIZE = 20

/**
 * 全文检索：MySQL FULLTEXT（ngram，覆盖 CJK）。唯一 raw SQL 场景——
 * 用户输入仅经 ${} 标签模板参数绑定（SQL 铁律：不拼接外部输入）。
 * Phase 6.7 教训：FULLTEXT 查询不得与 JOIN 混用（MySQL 1191：优化器无法
 * 匹配 FULLTEXT 索引）——来源/分类富化在第二步经 Prisma 参数化查询补齐。
 */
export async function searchArticles(
  query: string,
  page = 1,
): Promise<Omit<SearchResponse, 'entities'>> {
  const prisma: PrismaClient = getPrisma()
  const safePage = Math.max(1, page)
  const offset = (safePage - 1) * PAGE_SIZE

  const rows = await prisma.$queryRaw<FullTextRow[]>`
    SELECT a.id, a.title, a.summaryShort, a.publishedAt, a.importanceScore,
           MATCH(a.title, a.summaryShort) AGAINST (${query} IN NATURAL LANGUAGE MODE) AS score
    FROM Article AS a
    WHERE a.status = 'PUBLISHED'
      AND MATCH(a.title, a.summaryShort) AGAINST (${query} IN NATURAL LANGUAGE MODE)
    ORDER BY score DESC, a.publishedAt DESC
    LIMIT ${PAGE_SIZE} OFFSET ${offset}
  `

  const totalRows = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*) AS count
    FROM Article AS a
    WHERE a.status = 'PUBLISHED'
      AND MATCH(a.title, a.summaryShort) AGAINST (${query} IN NATURAL LANGUAGE MODE)
  `

  // 第二步：命中行富化（来源/分类，参数化 IN 查询，无外部拼接）
  const ids = rows.map((row) => row.id)
  const enrichRows =
    ids.length > 0
      ? await prisma.article.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            source: { select: { name: true, tier: true } },
            category: { select: { nameZh: true, nameEn: true } },
          },
        })
      : []
  const enrichById = new Map(enrichRows.map((row) => [row.id, row]))

  return {
    query,
    page: safePage,
    pageSize: PAGE_SIZE,
    total: Number(totalRows[0]?.count ?? 0),
    articles: rows.map((row) => {
      const enrich = enrichById.get(row.id)
      return {
        id: row.id,
        title: row.title,
        summaryShort: row.summaryShort,
        publishedAt: row.publishedAt,
        score: Number(row.score),
        importanceScore: row.importanceScore,
        source: enrich?.source ?? { name: '—', tier: 'T3' },
        category: enrich?.category ?? { nameZh: null, nameEn: null },
      }
    }),
  }
}

export async function searchAll(query: string, page = 1): Promise<SearchResponse> {
  const [articles, entities] = await Promise.all([
    searchArticles(query, page),
    (async () => {
      const prisma: PrismaClient = getPrisma()
      return prisma.entity.findMany({
        where: { name: { contains: query } },
        select: { id: true, type: true, name: true },
        take: 8,
      })
    })(),
  ])
  return { ...articles, entities }
}

export type { SignalListItem }
