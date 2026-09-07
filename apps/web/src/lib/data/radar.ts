import type { PrismaClient } from '@dsl-intelligence/database'
import { getPrisma } from '../prisma'

export type RadarType = 'COMPANY' | 'TECH'
export type RelationKindLabel = 'develops' | 'uses' | 'competes' | 'based_on' | 'related_to'

export interface RadarListItem {
  id: number
  name: string
  normalizedName: string
  description: string | null
  articleCount: number
}

export interface RadarDetail {
  id: number
  type: string
  name: string
  normalizedName: string
  description: string | null
  articleCount: number
  recentArticles: Array<{ id: number; title: string; publishedAt: Date }>
  timeline: Array<{ month: string; count: number }>
  relations: Array<{
    name: string
    normalizedName: string
    kind: RelationKindLabel
    direction: 'out' | 'in'
  }>
}

export interface GraphEdge {
  from: string
  to: string
  kind: RelationKindLabel
}

export async function listRadarEntities(type: RadarType, limit = 60): Promise<RadarListItem[]> {
  const prisma: PrismaClient = getPrisma()
  const entities = await prisma.entity.findMany({
    where: { type },
    select: {
      id: true,
      name: true,
      normalizedName: true,
      description: true,
      _count: {
        select: { articleEntities: { where: { article: { status: 'PUBLISHED' } } } },
      },
    },
    take: limit * 3,
  })
  return entities
    .map((entity) => ({
      id: entity.id,
      name: entity.name,
      normalizedName: entity.normalizedName,
      description: entity.description,
      articleCount: entity._count.articleEntities,
    }))
    .sort((a, b) => b.articleCount - a.articleCount || a.name.localeCompare(b.name))
    .slice(0, limit)
}

export async function getRadarDetail(type: RadarType, slug: string): Promise<RadarDetail | null> {
  const prisma: PrismaClient = getPrisma()
  const entity = await prisma.entity.findFirst({
    where: { normalizedName: slug, type },
    include: {
      relationsFrom: { include: { toEntity: { select: { name: true, normalizedName: true } } } },
      relationsTo: { include: { fromEntity: { select: { name: true, normalizedName: true } } } },
    },
  })
  if (!entity) return null

  const links = await prisma.articleEntity.findMany({
    where: { entityId: entity.id, article: { status: 'PUBLISHED' } },
    select: { article: { select: { id: true, title: true, publishedAt: true } } },
    orderBy: { article: { publishedAt: 'desc' } },
    take: 30,
  })
  const recentArticles = links.map((link) => link.article)
  const timeline = new Map<string, number>()
  for (const article of recentArticles) {
    const month = article.publishedAt.toISOString().slice(0, 7)
    timeline.set(month, (timeline.get(month) ?? 0) + 1)
  }

  return {
    id: entity.id,
    type: entity.type,
    name: entity.name,
    normalizedName: entity.normalizedName,
    description: entity.description,
    articleCount: recentArticles.length,
    recentArticles: recentArticles.slice(0, 10),
    timeline: [...timeline.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, count]) => ({ month, count })),
    relations: [
      ...entity.relationsFrom.map((relation) => ({
        name: relation.toEntity.name,
        normalizedName: relation.toEntity.normalizedName,
        kind: relation.kind,
        direction: 'out' as const,
      })),
      ...entity.relationsTo.map((relation) => ({
        name: relation.fromEntity.name,
        normalizedName: relation.fromEntity.normalizedName,
        kind: relation.kind,
        direction: 'in' as const,
      })),
    ],
  }
}

export async function listGraphEdges(limit = 100): Promise<GraphEdge[]> {
  const prisma: PrismaClient = getPrisma()
  const rows = await prisma.entityRelation.findMany({
    include: {
      fromEntity: { select: { name: true } },
      toEntity: { select: { name: true } },
    },
    orderBy: { id: 'asc' },
    take: limit,
  })
  return rows.map((row) => ({ from: row.fromEntity.name, to: row.toEntity.name, kind: row.kind }))
}
