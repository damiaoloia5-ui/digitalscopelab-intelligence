import type { PrismaClient } from '@prisma/client'

export interface AutoPublishStats {
  considered: number
  published: number
}

/**
 * 自动驾驶发布层（2026-10-03 用户裁定：情报站全自动运转，发布无需人工确认）。
 *
 * 边界（F-0 红线语义保留）：
 * - 只接管 ENRICHED → PUBLISHED 一跳——AI 加工成功即视为可发布；
 * - 人工 REJECTED / ARCHIVED 裁决永远优先：本服务按状态过滤，不会复活任何被拒文章；
 * - 发布副作用与 admin.moderate('PUBLISH') 完全一致（标签计数增量，
 *   DATABASE_DESIGN §3.3），未启用旗标时零行为变化。
 */
export class AutoPublishService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly maxPerRun = 200,
  ) {}

  async run(): Promise<AutoPublishStats> {
    const targets = await this.prisma.article.findMany({
      where: { status: 'ENRICHED' },
      select: { id: true },
      take: this.maxPerRun,
      orderBy: { id: 'asc' },
    })
    if (targets.length === 0) return { considered: 0, published: 0 }

    const ids = targets.map((t) => t.id)
    const now = new Date()

    await this.prisma.$transaction(async (tx) => {
      await tx.article.updateMany({
        where: { id: { in: ids }, status: 'ENRICHED' },
        data: { status: 'PUBLISHED', publishedAt: now, statusChangedAt: now },
      })
      const links = await tx.articleTag.findMany({
        where: { articleId: { in: ids } },
        select: { tagId: true },
      })
      const perTag = new Map<number, number>()
      for (const link of links) {
        perTag.set(link.tagId, (perTag.get(link.tagId) ?? 0) + 1)
      }
      for (const [tagId, delta] of perTag) {
        await tx.tag.update({
          where: { id: tagId },
          data: { useCount: { increment: delta } },
        })
      }
    })

    return { considered: targets.length, published: ids.length }
  }
}
