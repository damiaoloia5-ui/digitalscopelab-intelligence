import type { AiAnalysisKind, PrismaClient } from '@dsl-intelligence/database'
import type {
  AnalysisRecordInput,
  ArticleForEnrich,
  EnrichRepository,
  EnrichResultInput,
} from './enrich.repository'

export class PrismaEnrichRepository implements EnrichRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listCategorySlugs() {
    return this.prisma.category.findMany({
      select: { id: true, slug: true },
      orderBy: { sortOrder: 'asc' },
    })
  }

  async listArticlesForEnrich(limit: number): Promise<ArticleForEnrich[]> {
    // T1 优先（预算护栏的一部分：高质量源先富化）
    const tierOrder = { T1: 1, T2: 2, T3: 3 } as const
    const rows = await this.prisma.article.findMany({
      where: { status: 'INGESTED' },
      select: {
        id: true,
        title: true,
        language: true,
        contentExtract: true,
        categoryId: true,
        source: { select: { name: true, tier: true, defaultCategoryId: true } },
      },
      take: limit * 3,
      orderBy: { publishedAt: 'desc' },
    })
    return rows
      .sort((a, b) => tierOrder[a.source.tier] - tierOrder[b.source.tier])
      .slice(0, limit)
      .map((row) => ({
        id: row.id,
        title: row.title,
        language: row.language,
        contentExtract: row.contentExtract,
        sourceName: row.source.name,
        sourceTier: row.source.tier,
        defaultCategoryId: row.source.defaultCategoryId,
      }))
  }

  async hasOkAnalysis(
    articleId: number,
    kind: AiAnalysisKind,
    promptVersion: string,
    inputHash: string,
  ) {
    const row = await this.prisma.aiAnalysis.findFirst({
      where: { articleId, kind, promptVersion, inputHash, status: { in: ['OK', 'RETRIED'] } },
      select: { id: true },
    })
    return row !== null
  }

  async createAnalysis(record: AnalysisRecordInput): Promise<void> {
    await this.prisma.aiAnalysis.create({
      data: {
        articleId: record.articleId,
        kind: record.kind,
        model: record.model,
        promptVersion: record.promptVersion,
        inputHash: record.inputHash,
        output: record.output as object,
        tokensIn: record.tokensIn,
        tokensOut: record.tokensOut,
        latencyMs: record.latencyMs,
        status: record.status,
        ...(record.costUsd !== undefined ? { costUsd: record.costUsd } : {}),
      },
    })
  }

  async markAnalysisFailed(
    articleId: number,
    kind: AiAnalysisKind,
    model: string,
    promptVersion: string,
    inputHash: string,
    error: string,
  ) {
    await this.prisma.aiAnalysis.create({
      data: {
        articleId,
        kind,
        model,
        promptVersion,
        inputHash,
        output: { error: error.slice(0, 500) },
        status: 'FAILED',
      },
    })
  }

  async applyEnriched(articleId: number, result: EnrichResultInput): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      if (result.tags.length > 0) {
        for (const slug of result.tags) {
          const tag = await tx.tag.upsert({
            where: { slug },
            update: {},
            create: { slug, name: slug },
          })
          await tx.articleTag.upsert({
            where: { articleId_tagId: { articleId, tagId: tag.id } },
            update: {},
            create: { articleId, tagId: tag.id },
          })
        }
      }
      for (const entity of result.entities) {
        const created = await tx.entity.upsert({
          where: { normalizedName: entity.normalizedName },
          update: { type: entity.type },
          create: { type: entity.type, name: entity.name, normalizedName: entity.normalizedName },
        })
        await tx.articleEntity.upsert({
          where: { articleId_entityId: { articleId, entityId: created.id } },
          update: { relevance: entity.relevance },
          create: { articleId, entityId: created.id, relevance: entity.relevance },
        })
      }
      await tx.article.update({
        where: { id: articleId },
        data: {
          categoryId: result.categoryId,
          summaryShort: result.summaryShort,
          status: 'ENRICHED',
          statusChangedAt: new Date(),
        },
      })
    })
  }

  async tokensUsedToday(now: Date): Promise<number> {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const agg = await this.prisma.aiAnalysis.aggregate({
      where: { createdAt: { gte: start } },
      _sum: { tokensIn: true, tokensOut: true },
    })
    return (agg._sum.tokensIn ?? 0) + (agg._sum.tokensOut ?? 0)
  }
}
