import type { PrismaClient } from '@dsl-intelligence/database'
import { getPrisma } from '../prisma'

export interface BriefListItem {
  briefDate: string // YYYY-MM-DD
  titleZh: string | null
  titleEn: string | null
}

export interface BriefSectionItem {
  id: number
  kind: string
  sectionOrder: number
  title: string
  bodyMarkdown: string
  articleRefs: number[] | null
  aiGenerated: boolean
}

export interface InsightItem {
  id: number
  targetType: string
  targetId: number
  kind: 'EDITOR_NOTE' | 'EXPERT_TAKE' | 'CORRECTION'
  bodyMarkdown: string
  authorName: string
}

export interface BriefDetailData {
  briefDate: string
  titleZh: string | null
  titleEn: string | null
  editorNote: string | null
  metricsSnapshot: { articles?: number; clusters?: number } | null
  sections: BriefSectionItem[]
  insights: InsightItem[]
}

function toDateString(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export async function listPublishedBriefs(page = 1, pageSize = 20): Promise<BriefListItem[]> {
  const prisma: PrismaClient = getPrisma()
  const rows = await prisma.dailyBrief.findMany({
    where: { status: 'PUBLISHED' },
    orderBy: { briefDate: 'desc' },
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: { briefDate: true, titleZh: true, titleEn: true },
  })
  return rows.map((row) => ({ ...row, briefDate: toDateString(row.briefDate) }))
}

export async function latestPublishedBrief(): Promise<BriefListItem | null> {
  return (await listPublishedBriefs(1, 1))[0] ?? null
}

export async function getPublishedBrief(date: string): Promise<BriefDetailData | null> {
  const prisma: PrismaClient = getPrisma()
  const brief = await prisma.dailyBrief.findUnique({
    where: { briefDate: new Date(`${date}T00:00:00.000Z`) },
    include: { sections: { orderBy: { sectionOrder: 'asc' } } },
  })
  if (!brief || brief.status !== 'PUBLISHED') return null

  const insights = await prisma.humanInsight.findMany({
    where: { targetType: 'BRIEF', targetId: brief.id, isVisible: true },
    orderBy: { createdAt: 'asc' },
  })

  return {
    briefDate: toDateString(brief.briefDate),
    titleZh: brief.titleZh,
    titleEn: brief.titleEn,
    editorNote: brief.editorNote,
    metricsSnapshot: (brief.metricsSnapshot as BriefDetailData['metricsSnapshot']) ?? null,
    sections: brief.sections.map((section) => ({
      id: section.id,
      kind: section.kind,
      sectionOrder: section.sectionOrder,
      title: section.title,
      bodyMarkdown: section.bodyMarkdown,
      articleRefs: Array.isArray(section.articleRefs) ? (section.articleRefs as number[]) : null,
      aiGenerated: section.aiGenerated,
    })),
    insights: insights.map((insight) => ({
      id: insight.id,
      targetType: insight.targetType,
      targetId: insight.targetId,
      kind: insight.kind,
      bodyMarkdown: insight.bodyMarkdown,
      authorName: insight.authorName,
    })),
  }
}

/** 文章级人工洞察（Human Insight Layer，M3 启用） */
export async function articleInsights(articleId: number): Promise<InsightItem[]> {
  const prisma: PrismaClient = getPrisma()
  const rows = await prisma.humanInsight.findMany({
    where: { targetType: 'ARTICLE', targetId: articleId, isVisible: true },
    orderBy: { createdAt: 'asc' },
  })
  return rows.map((row) => ({
    id: row.id,
    targetType: row.targetType,
    targetId: row.targetId,
    kind: row.kind,
    bodyMarkdown: row.bodyMarkdown,
    authorName: row.authorName,
  }))
}

/** 简报/文章引用条目（白名单：仅 id/title） */
export async function articlesByIds(ids: number[]) {
  const prisma: PrismaClient = getPrisma()
  if (ids.length === 0) return []
  return prisma.article.findMany({
    where: { id: { in: ids }, status: 'PUBLISHED' },
    select: { id: true, title: true },
  })
}
