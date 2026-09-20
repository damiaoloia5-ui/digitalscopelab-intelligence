import type { PrismaClient } from '@dsl-intelligence/database'
import type { AiProvider } from '../../ai/provider'
import { sha256Hex } from '../../lib/hash'
import { notifyRevalidate } from '../../lib/webhook'
import {
  composeSkeletonSections,
  loadClustersForDate,
  loadTrendLines,
  type BriefCluster,
} from './composer'

export interface BriefGenerateStats {
  date: string
  clusters: number
  articles: number
  sections: number
  aiDrafted: boolean
  tokensUsed: number
}

export interface BriefSectionUpdate {
  id: number
  title?: string
  bodyMarkdown?: string
  sectionOrder?: number
}

/** Daily Brief 生命周期：generate（DRAFT）→ edit → publish / unpublish。 */
export class BriefService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly deps: {
      provider: AiProvider | null
      webPublicUrl: string
      revalidateSecret: string
    },
  ) {}

  /** 生成/重建某日草稿（AI 可用时起草 AI 文案；不可用时输出真实数据骨架）。 */
  async generateDraft(date: Date): Promise<BriefGenerateStats> {
    const briefDate = utcDay(date)
    const clusters = await loadClustersForDate(this.prisma, briefDate)
    // Phase 6.5.5：TRENDS 段注入真实 7 日对比（无数据时骨架诚实占位）
    const trends = await loadTrendLines(this.prisma)
    const skeleton = composeSkeletonSections(clusters, trends)

    let sections: Array<{
      kind:
        | 'LEAD'
        | 'TOP_SIGNALS'
        | 'INDUSTRY_IMPACT'
        | 'DEVELOPER_IMPACT'
        | 'FUTURE_WATCH'
        | 'READING_LIST'
      sectionOrder: number
      title: string
      bodyMarkdown: string
      articleRefs: number[]
      aiGenerated: boolean
    }> = skeleton
    let aiDrafted = false
    let tokensUsed = 0

    if (this.deps.provider) {
      try {
        const drafted = await this.draftWithAi(this.deps.provider, clusters, skeleton)
        sections = drafted.sections
        tokensUsed = drafted.tokensUsed
        aiDrafted = true
      } catch (err) {
        console.warn(
          '[brief] AI draft failed, falling back to skeleton:',
          err instanceof Error ? err.message : err,
        )
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.dailyBrief.findUnique({ where: { briefDate } })
      if (existing && existing.status === 'PUBLISHED') {
        throw new Error(
          `brief ${briefDate.toISOString().slice(0, 10)} already PUBLISHED — unpublish first`,
        )
      }
      const brief =
        existing ??
        (await tx.dailyBrief.create({
          data: {
            briefDate,
            status: 'DRAFT',
            generatedAt: new Date(),
            metricsSnapshot: {
              articles: clusters.reduce((n, c) => n + c.articles.length, 0),
              clusters: clusters.length,
            },
          },
        }))
      await tx.dailyBriefSection.deleteMany({ where: { briefId: brief.id } })
      await tx.dailyBriefSection.createMany({
        data: sections.map((section) => ({ ...section, briefId: brief.id })),
      })
      await tx.dailyBrief.update({
        where: { id: brief.id },
        data: { generatedAt: new Date(), status: 'DRAFT' },
      })
    })

    return {
      date: briefDate.toISOString().slice(0, 10),
      clusters: clusters.length,
      articles: clusters.reduce((n, c) => n + c.articles.length, 0),
      sections: sections.length,
      aiDrafted,
      tokensUsed,
    }
  }

  private async draftWithAi(
    provider: AiProvider,
    clusters: BriefCluster[],
    skeleton: ReturnType<typeof composeSkeletonSections>,
  ) {
    const { z } = await import('zod')
    const schema = z.object({
      lead: z.string().min(10).max(600),
      industryImpact: z.string().min(10).max(600),
      developerImpact: z.string().min(10).max(600),
      futureWatch: z.string().min(4).max(400),
    })
    const context = clusters
      .slice(0, 8)
      .map(
        (c) =>
          `- ${c.articles[0]?.title ?? ''}（${c.sourceCount} sources${c.articles[0]?.summaryShort ? `；摘要：${c.articles[0].summaryShort.slice(0, 120)}` : ''}）`,
      )
      .join('\n')
    const result = await provider.completeJson(
      {
        system:
          'You are the chief editor of a Chinese-language daily tech intelligence brief. ' +
          'Write concise, analytical Chinese prose based only on the given signals. Respond with JSON only.',
        user: JSON.stringify({
          task: 'daily-brief-draft',
          note: '全部字段用简体中文；分析性口吻，不做新闻罗列',
          signals: context,
          outputFormat: {
            lead: '今日最大科技事件的分析（2-4 句）',
            industryImpact: '行业影响分析（2-4 句）',
            developerImpact: '开发者影响分析（2-4 句）',
            futureWatch: '后续观察点（1-2 句）',
          },
        }),
      },
      schema,
    )

    const text = (section: (typeof skeleton)[number], body: string): typeof section => ({
      ...section,
      bodyMarkdown: body,
      aiGenerated: true,
    })
    return {
      tokensUsed: result.tokensIn + result.tokensOut,
      sections: [
        text(skeleton[0]!, `${result.data.lead}\n${skeleton[0]?.bodyMarkdown ?? ''}`),
        skeleton[1]!,
        text(skeleton[2]!, result.data.industryImpact),
        text(skeleton[3]!, result.data.developerImpact),
        text(skeleton[4]!, result.data.futureWatch),
      ].filter(Boolean),
    }
  }

  async listBriefs(page: number, pageSize = 20) {
    return this.prisma.dailyBrief.findMany({
      orderBy: { briefDate: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        briefDate: true,
        status: true,
        publishedAt: true,
        generatedAt: true,
        titleZh: true,
        titleEn: true,
      },
    })
  }

  async getBrief(date: string) {
    const briefDate = new Date(`${date}T00:00:00.000Z`)
    return this.prisma.dailyBrief.findUnique({
      where: { briefDate },
      include: { sections: { orderBy: { sectionOrder: 'asc' } } },
    })
  }

  async update(
    date: string,
    input: {
      editorNote?: string
      titleZh?: string
      titleEn?: string
      sections?: BriefSectionUpdate[]
    },
  ) {
    const brief = await this.getBriefOrThrow(date)
    if (brief.status === 'PUBLISHED')
      throw new Error('published brief is immutable — unpublish first')
    await this.prisma.$transaction(async (tx) => {
      await tx.dailyBrief.update({
        where: { id: brief.id },
        data: {
          ...(input.editorNote !== undefined ? { editorNote: input.editorNote } : {}),
          ...(input.titleZh !== undefined ? { titleZh: input.titleZh } : {}),
          ...(input.titleEn !== undefined ? { titleEn: input.titleEn } : {}),
        },
      })
      for (const section of input.sections ?? []) {
        await tx.dailyBriefSection.update({
          where: { id: section.id },
          data: {
            ...(section.title !== undefined ? { title: section.title } : {}),
            ...(section.bodyMarkdown !== undefined ? { bodyMarkdown: section.bodyMarkdown } : {}),
            ...(section.sectionOrder !== undefined ? { sectionOrder: section.sectionOrder } : {}),
          },
        })
      }
    })
    return { ok: true }
  }

  async publish(date: string, adminId: number | null, adminName: string) {
    const brief = await this.getBriefOrThrow(date)
    if (brief.status === 'PUBLISHED') throw new Error('already published')
    await this.prisma.dailyBrief.update({
      where: { id: brief.id },
      data: {
        status: 'PUBLISHED',
        publishedAt: new Date(),
        publishedByAdminId: adminId,
        publishedByAdminName: adminName,
      },
    })
    const notified = await notifyRevalidate(this.deps.webPublicUrl, this.deps.revalidateSecret, {
      type: 'brief',
      date,
    })
    return { ok: true, revalidateNotified: notified }
  }

  async unpublish(date: string) {
    const brief = await this.getBriefOrThrow(date)
    if (brief.status !== 'PUBLISHED') throw new Error('not published')
    await this.prisma.dailyBrief.update({ where: { id: brief.id }, data: { status: 'ARCHIVED' } })
    const notified = await notifyRevalidate(this.deps.webPublicUrl, this.deps.revalidateSecret, {
      type: 'brief',
      date,
    })
    return { ok: true, revalidateNotified: notified }
  }

  private async getBriefOrThrow(date: string) {
    const brief = await this.getBrief(date)
    if (!brief) throw new Error(`brief ${date} not found`)
    return brief
  }
}

function utcDay(date: Date): Date {
  const d = new Date(date)
  d.setUTCHours(0, 0, 0, 0)
  return d
}

/** 供 brief 生成记录 AiAnalysis（AI 起草可审计）。 */
export function briefInputHash(clusters: BriefCluster[]): string {
  return sha256Hex(
    clusters
      .map((c) => c.clusterKey)
      .sort()
      .join('|'),
  )
}
