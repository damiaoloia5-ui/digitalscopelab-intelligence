import type { AiAnalysisKind, SourceTier } from '@dsl-intelligence/database'

export interface ArticleForEnrich {
  id: number
  title: string
  language: string
  contentExtract: string | null
  sourceName: string
  sourceTier: SourceTier
  defaultCategoryId: number | null
}

export interface AnalysisRecordInput {
  articleId: number
  kind: AiAnalysisKind
  model: string
  promptVersion: string
  inputHash: string
  output: unknown
  tokensIn: number
  tokensOut: number
  latencyMs: number
  status: 'OK' | 'RETRIED' | 'FAILED'
  costUsd?: number
}

export interface EntityLink {
  type: 'COMPANY' | 'PERSON' | 'TECH' | 'PRODUCT' | 'LAB'
  name: string
  normalizedName: string
  relevance: number
}

export interface EnrichResultInput {
  categoryId: number | null
  summaryShort: string | null
  tags: string[]
  entities: EntityLink[]
}

/** enrich 仓储接口（测试用内存实现）。 */
export interface EnrichRepository {
  listCategorySlugs(): Promise<Array<{ id: number; slug: string }>>
  listArticlesForEnrich(limit: number): Promise<ArticleForEnrich[]>
  hasOkAnalysis(
    articleId: number,
    kind: AiAnalysisKind,
    promptVersion: string,
    inputHash: string,
  ): Promise<boolean>
  createAnalysis(record: AnalysisRecordInput): Promise<void>
  markAnalysisFailed(
    articleId: number,
    kind: AiAnalysisKind,
    model: string,
    promptVersion: string,
    inputHash: string,
    error: string,
  ): Promise<void>
  applyEnriched(articleId: number, result: EnrichResultInput): Promise<void>
  tokensUsedToday(now: Date): Promise<number>
}
