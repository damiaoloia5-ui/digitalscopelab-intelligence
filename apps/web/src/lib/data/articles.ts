import type { PrismaClient } from '@dsl-intelligence/database'
import { getPrisma } from '../prisma'

export type SortKey = 'importance' | 'recent'

export interface SignalListItem {
  id: number
  title: string
  url: string
  language: string
  publishedAt: Date
  importanceScore: number | null
  summaryShort: string | null
  clusterKey: string | null
  source: { code: string; name: string; tier: string }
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
  source: { select: { code: true, name: true, tier: true } },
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
  source: { code: string; name: string; tier: string }
  category: { slug: string; nameZh: string; nameEn: string } | null
  articleTags: Array<{ tag: { slug: string } }>
}

function toListItem(row: Row): BriefDetail {
  const { articleTags, ...rest } = row
  return { ...rest, tags: articleTags.map((at) => at.tag.slug) }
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
