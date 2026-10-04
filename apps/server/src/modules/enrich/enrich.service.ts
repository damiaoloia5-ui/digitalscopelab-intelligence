import { TokenBudget } from '../../ai/budget'
import type { AiProvider } from '../../ai/provider'
import { AiNotConfiguredError } from '../../ai/provider'
import {
  CLASSIFY_PROMPT_VERSION,
  ClassifyOutputSchema,
  buildClassifyPrompt,
} from '../../ai/prompts/classify'
import {
  ENTITIES_PROMPT_VERSION,
  EntitiesOutputSchema,
  buildEntitiesPrompt,
  normalizeEntityName,
} from '../../ai/prompts/entities'
import {
  IMPACT_PROMPT_VERSION,
  ImpactOutputSchema,
  buildImpactPrompt,
} from '../../ai/prompts/impact'
import {
  SUMMARY_PROMPT_VERSION,
  SummaryOutputSchema,
  buildSummaryPrompt,
  type SummaryLocale,
} from '../../ai/prompts/summary'
import { sha256Hex } from '../../lib/hash'
import { truncateText } from '../../lib/html'
import { logger } from '../../lib/logger'
import type { ArticleForEnrich, EnrichRepository } from './enrich.repository'

export interface EnrichStats {
  candidates: number
  enriched: number
  skippedUnchanged: number
  failed: number
  budgetStopped: boolean
  aiNotConfigured: boolean
  tokensUsed: number
  tokenBudget: number
  costUsdToday: number
}

export interface EnrichServiceDeps {
  repo: EnrichRepository
  provider: AiProvider
  budget: TokenBudget
  batchLimit: number
  classifyConfidenceThreshold?: number
  /** 成本费率（USD/1K tokens），写入 AiAnalysis.costUsd（默认 0=只记 tokens） */
  costPer1kIn?: number
  costPer1kOut?: number
  /** AI 摘要输出语言（V0.14 #5；默认 zh-CN，en-US 时 summary/keyPoints 英文输出） */
  summaryLocale?: SummaryLocale
  now?: () => Date
}

const CLASSIFY_MIN_CONFIDENCE = 0.6

/**
 * ENRICH 阶段：CLASSIFY → ENTITIES → SUMMARY → IMPACT（全部走 AiProvider 抽象）。
 * 每次调用记录 AiAnalysis（模型/promptVersion/inputHash/tokens/延迟/成本），
 * 同输入同版本不重复调用（inputHash 缓存）；预算超限停批。
 */
export class EnrichService {
  private readonly now: () => Date

  constructor(private readonly deps: EnrichServiceDeps) {
    this.now = deps.now ?? (() => new Date())
  }

  async run(): Promise<EnrichStats> {
    const stats: EnrichStats = {
      candidates: 0,
      enriched: 0,
      skippedUnchanged: 0,
      failed: 0,
      budgetStopped: false,
      aiNotConfigured: false,
      tokensUsed: 0,
      tokenBudget: this.deps.budget.limit,
      costUsdToday: 0,
    }

    const categories = await this.deps.repo.listCategorySlugs()
    const categoryBySlug = new Map(categories.map((c) => [c.slug, c.id] as const))
    const articles = await this.deps.repo.listArticlesForEnrich(this.deps.batchLimit)
    stats.candidates = articles.length

    for (const article of articles) {
      if (!(await this.deps.budget.canSpend())) {
        stats.budgetStopped = true
        logger.warn(
          { used: this.deps.budget.used(), limit: this.deps.budget.limit },
          'enrich: budget exhausted',
        )
        break
      }
      try {
        const enriched = await this.enrichOne(article, categoryBySlug, stats)
        if (enriched) stats.enriched += 1
      } catch (err) {
        if (err instanceof AiNotConfiguredError) {
          stats.aiNotConfigured = true
          break
        }
        stats.failed += 1
        logger.warn({ err, articleId: article.id }, 'enrich: article failed')
      }
    }
    stats.tokensUsed = this.deps.budget.used()
    return stats
  }

  private async enrichOne(
    article: ArticleForEnrich,
    categoryBySlug: Map<string, number>,
    stats: EnrichStats,
  ): Promise<boolean> {
    const excerpt = truncateText(article.contentExtract ?? article.title, 3000)
    const inputHash = sha256Hex(`${article.title}\n${excerpt}`)

    // 同输入短路（各步骤同版本检查；inputHash 成本缓存）
    if (
      await this.deps.repo.hasOkAnalysis(article.id, 'CLASSIFY', CLASSIFY_PROMPT_VERSION, inputHash)
    ) {
      stats.skippedUnchanged += 1
      return false
    }

    const provider = this.deps.provider

    // 1. CLASSIFY
    const classifyPrompt = buildClassifyPrompt({
      title: article.title,
      excerpt,
      categorySlugs: [...categoryBySlug.keys()],
    })
    const classify = await provider.completeJson(classifyPrompt, ClassifyOutputSchema)
    this.deps.budget.record(classify.tokensIn, classify.tokensOut)
    await this.deps.repo.createAnalysis({
      articleId: article.id,
      kind: 'CLASSIFY',
      model: classify.model,
      promptVersion: CLASSIFY_PROMPT_VERSION,
      inputHash,
      output: classify.data,
      tokensIn: classify.tokensIn,
      tokensOut: classify.tokensOut,
      latencyMs: classify.latencyMs,
      status: classify.retried ? 'RETRIED' : 'OK',
      costUsd: this.recordCost(stats, classify.tokensIn, classify.tokensOut),
    })

    const confidence = classify.data.category.confidence
    const classified =
      confidence >= (this.deps.classifyConfidenceThreshold ?? CLASSIFY_MIN_CONFIDENCE)
        ? (categoryBySlug.get(classify.data.category.slug) ?? article.defaultCategoryId)
        : article.defaultCategoryId

    // 2. ENTITIES
    const entitiesPrompt = buildEntitiesPrompt({ title: article.title, excerpt })
    const entities = await provider.completeJson(entitiesPrompt, EntitiesOutputSchema)
    this.deps.budget.record(entities.tokensIn, entities.tokensOut)
    await this.deps.repo.createAnalysis({
      articleId: article.id,
      kind: 'ENTITIES',
      model: entities.model,
      promptVersion: ENTITIES_PROMPT_VERSION,
      inputHash,
      output: entities.data,
      tokensIn: entities.tokensIn,
      tokensOut: entities.tokensOut,
      latencyMs: entities.latencyMs,
      status: entities.retried ? 'RETRIED' : 'OK',
      costUsd: this.recordCost(stats, entities.tokensIn, entities.tokensOut),
    })

    // 3. SUMMARY（生成式摘要——输出语言随 AI_SUMMARY_LOCALE，V0.14 #5）
    const summaryPrompt = buildSummaryPrompt({
      title: article.title,
      excerpt,
      sourceName: article.sourceName,
      language: article.language,
      locale: this.deps.summaryLocale ?? 'zh-CN',
    })
    const summary = await provider.completeJson(summaryPrompt, SummaryOutputSchema)
    this.deps.budget.record(summary.tokensIn, summary.tokensOut)
    await this.deps.repo.createAnalysis({
      articleId: article.id,
      kind: 'SUMMARY_SHORT',
      model: summary.model,
      promptVersion: SUMMARY_PROMPT_VERSION,
      inputHash,
      output: summary.data,
      tokensIn: summary.tokensIn,
      tokensOut: summary.tokensOut,
      latencyMs: summary.latencyMs,
      status: summary.retried ? 'RETRIED' : 'OK',
      costUsd: this.recordCost(stats, summary.tokensIn, summary.tokensOut),
    })

    // 4. IMPACT（行业 / 开发者影响 + 前瞻——M3 正式接入）
    const impactPrompt = buildImpactPrompt({
      title: article.title,
      excerpt,
      sourceName: article.sourceName,
    })
    const impact = await provider.completeJson(impactPrompt, ImpactOutputSchema)
    this.deps.budget.record(impact.tokensIn, impact.tokensOut)
    await this.deps.repo.createAnalysis({
      articleId: article.id,
      kind: 'IMPACT',
      model: impact.model,
      promptVersion: IMPACT_PROMPT_VERSION,
      inputHash,
      output: impact.data,
      tokensIn: impact.tokensIn,
      tokensOut: impact.tokensOut,
      latencyMs: impact.latencyMs,
      status: impact.retried ? 'RETRIED' : 'OK',
      costUsd: this.recordCost(stats, impact.tokensIn, impact.tokensOut),
    })

    await this.deps.repo.applyEnriched(article.id, {
      categoryId: classified,
      summaryShort: summary.data.summary,
      tags: classify.data.tags,
      entities: entities.data.entities.map((e) => ({
        type: e.type,
        name: e.name.trim(),
        normalizedName: normalizeEntityName(e.name),
        relevance: e.relevance,
      })),
    })
    return true
  }

  private recordCost(stats: EnrichStats, tokensIn: number, tokensOut: number): number {
    const cost = this.costOf(tokensIn, tokensOut)
    stats.costUsdToday = Number((stats.costUsdToday + cost).toFixed(6))
    return cost
  }

  private costOf(tokensIn: number, tokensOut: number): number {
    const cost =
      (tokensIn / 1000) * (this.deps.costPer1kIn ?? 0) +
      (tokensOut / 1000) * (this.deps.costPer1kOut ?? 0)
    return Number(cost.toFixed(6))
  }
}
