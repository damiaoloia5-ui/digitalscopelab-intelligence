import type { PrismaClient } from '@dsl-intelligence/database'
import { getPrisma } from '../prisma'

export interface EntityRef {
  id: number
  type: string
  name: string
  articleCount?: number
}

export async function entitiesForArticle(articleId: number): Promise<EntityRef[]> {
  const prisma: PrismaClient = getPrisma()
  const links = await prisma.articleEntity.findMany({
    where: { articleId },
    select: { relevance: true, entity: { select: { id: true, type: true, name: true } } },
    orderBy: { relevance: 'desc' },
    take: 12,
  })
  return links.map((l) => l.entity)
}

/** Dashboard「公司 · 技术关联」：高共现实体（近 7 日） */
export async function topEntities(
  days = 7,
  limit = 10,
): Promise<Array<EntityRef & { articleCount: number }>> {
  const prisma: PrismaClient = getPrisma()
  const since = new Date(Date.now() - days * 86_400_000)
  const rows = await prisma.articleEntity.findMany({
    where: { article: { status: 'PUBLISHED', publishedAt: { gte: since } } },
    select: { entityId: true, entity: { select: { id: true, type: true, name: true } } },
    take: 2000,
  })
  const counts = new Map<number, { entity: EntityRef; count: number }>()
  for (const row of rows) {
    const existing = counts.get(row.entityId)
    if (existing) existing.count += 1
    else counts.set(row.entityId, { entity: row.entity, count: 1 })
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map(({ entity, count }) => ({ ...entity, articleCount: count }))
}

export async function searchEntities(q: string, limit = 8): Promise<EntityRef[]> {
  const prisma: PrismaClient = getPrisma()
  return prisma.entity.findMany({
    where: { name: { contains: q } },
    select: { id: true, type: true, name: true },
    orderBy: { normalizedName: 'asc' },
    take: limit,
  })
}
