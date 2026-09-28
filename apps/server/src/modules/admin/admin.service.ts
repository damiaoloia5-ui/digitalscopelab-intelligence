import { z } from 'zod'
import type { ArticleStatus, PrismaClient } from '@dsl-intelligence/database'
import { ERROR_CODES } from '@dsl-intelligence/shared'
import { nextArticleStatus } from '../../lib/article-status'

export class AdminServiceError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

const QUEUE_PAGE_SIZE = 20

export interface QueueQuery {
  status?: ArticleStatus
  page: number
}

/** M1 审核/发布最小面（完整 Admin UI 在 DigitalScope Admin / M4 落地）。 */
export class AdminService {
  constructor(private readonly prisma: PrismaClient) {}

  async listQueue(query: QueueQuery) {
    const page = Math.max(1, query.page)
    const where = { status: query.status ?? { in: ['INGESTED', 'ENRICHED'] as ArticleStatus[] } }
    const [total, items] = await this.prisma.$transaction([
      this.prisma.article.count({ where }),
      this.prisma.article.findMany({
        where,
        // 字段级白名单：不含 contentExtract（版权红线，TECH §8.7）
        select: {
          id: true,
          title: true,
          url: true,
          language: true,
          status: true,
          publishedAt: true,
          fetchedAt: true,
          importanceScore: true,
          summaryShort: true,
          clusterKey: true,
          source: { select: { code: true, name: true, tier: true } },
          category: { select: { slug: true, nameZh: true } },
          articleTags: { select: { tag: { select: { slug: true } } } },
        },
        orderBy: [{ publishedAt: 'desc' }],
        skip: (page - 1) * QUEUE_PAGE_SIZE,
        take: QUEUE_PAGE_SIZE,
      }),
    ])
    return {
      total,
      page,
      pageSize: QUEUE_PAGE_SIZE,
      items: items.map((item) => ({
        ...item,
        tags: item.articleTags.map((at) => at.tag.slug),
        articleTags: undefined,
      })),
    }
  }

  async moderate(articleId: number, action: 'PUBLISH' | 'REJECT' | 'ARCHIVE', reason?: string) {
    const article = await this.prisma.article.findUnique({
      where: { id: articleId },
      select: { id: true, status: true },
    })
    if (!article) {
      throw new AdminServiceError(404, ERROR_CODES.NOT_FOUND, `article ${articleId} not found`)
    }
    const next = nextArticleStatus(article.status, action)
    if (!next) {
      throw new AdminServiceError(
        409,
        ERROR_CODES.VALIDATION_ERROR,
        `cannot ${action} from status ${article.status}`,
      )
    }
    if (action === 'REJECT' && !reason) {
      throw new AdminServiceError(400, ERROR_CODES.VALIDATION_ERROR, 'rejection requires a reason')
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.article.update({
        where: { id: articleId },
        data: {
          status: next,
          statusChangedAt: new Date(),
          rejectionReason: action === 'REJECT' ? reason : null,
        },
      })
      if (next === 'PUBLISHED') {
        // 发布时递增标签计数（DATABASE_DESIGN §3.3：发布时增量维护）
        const links = await tx.articleTag.findMany({
          where: { articleId },
          select: { tagId: true },
        })
        if (links.length > 0) {
          await tx.tag.updateMany({
            where: { id: { in: links.map((l) => l.tagId) } },
            data: { useCount: { increment: 1 } },
          })
        }
      }
    })
    return { id: articleId, status: next }
  }

  async listJobs(page: number) {
    const safePage = Math.max(1, page)
    return this.prisma.ingestJob.findMany({
      orderBy: { startedAt: 'desc' },
      skip: (safePage - 1) * QUEUE_PAGE_SIZE,
      take: QUEUE_PAGE_SIZE,
    })
  }

  async overview() {
    const statuses = ['INGESTED', 'ENRICHED', 'PUBLISHED', 'REJECTED', 'ARCHIVED'] as const
    const entries = await Promise.all(
      statuses.map(
        async (status) => [status, await this.prisma.article.count({ where: { status } })] as const,
      ),
    )
    const [sources, jobs, sourceHealth] = await Promise.all([
      this.prisma.source.count(),
      this.prisma.ingestJob.count(),
      // INTEL-SOURCE-HEALTH：源健康一等数据（Admin 概览直读）
      this.prisma.source.findMany({
        select: {
          id: true,
          code: true,
          name: true,
          isActive: true,
          lastFetchedAt: true,
          lastStatus: true,
          consecutiveFailures: true,
          lastError: true,
        },
        orderBy: { consecutiveFailures: 'desc' },
      }),
    ])
    return {
      articles: Object.fromEntries(entries),
      sources,
      jobs,
      sourceHealth: sourceHealth.map((s) => ({
        ...s,
        // 语义化健康状态：FUSED = 连续失败 ≥3 且未恢复（退避中）；DEGRADED = PARTIAL
        health:
          s.consecutiveFailures >= 3
            ? 'FUSED'
            : s.lastStatus === 'FAILED'
              ? 'FAILED'
              : s.lastStatus === 'PARTIAL'
                ? 'DEGRADED'
                : s.isActive
                  ? 'OK'
                  : 'DISABLED',
      })),
    }
  }
}

export const ModerateBodySchema = z.object({
  action: z.enum(['PUBLISH', 'REJECT', 'ARCHIVE']),
  reason: z.string().max(200).optional(),
})

export const InsightBodySchema = z.object({
  targetType: z.enum(['ARTICLE', 'CATEGORY', 'BRIEF']),
  targetId: z.number().int().positive(),
  kind: z.enum(['EDITOR_NOTE', 'EXPERT_TAKE', 'CORRECTION']),
  bodyMarkdown: z.string().min(4).max(4000),
  authorName: z.string().min(1).max(64),
  isVisible: z.boolean().default(true),
})

export const InsightPatchSchema = z.object({
  bodyMarkdown: z.string().min(4).max(4000).optional(),
  kind: z.enum(['EDITOR_NOTE', 'EXPERT_TAKE', 'CORRECTION']).optional(),
  authorName: z.string().min(1).max(64).optional(),
  isVisible: z.boolean().optional(),
})

/** Human Insight Layer 管理（M3 正式启用）：AI 与人工洞察严格分层。 */
export class InsightService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(targetType?: 'ARTICLE' | 'CATEGORY' | 'BRIEF', targetId?: number) {
    return this.prisma.humanInsight.findMany({
      where: {
        ...(targetType ? { targetType } : {}),
        ...(targetId ? { targetId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })
  }

  async create(input: z.infer<typeof InsightBodySchema>) {
    return this.prisma.humanInsight.create({ data: input })
  }

  async update(id: number, input: z.infer<typeof InsightPatchSchema>) {
    return this.prisma.humanInsight.update({ where: { id }, data: input })
  }

  async remove(id: number) {
    await this.prisma.humanInsight.delete({ where: { id } })
    return { ok: true }
  }
}
