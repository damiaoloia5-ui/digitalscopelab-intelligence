import { describe, expect, it } from 'vitest'
import { TokenBudget } from '../../ai/budget'
import { FakeAiProvider } from '../../ai/fake.provider'
import { CLASSIFY_PROMPT_VERSION } from '../../ai/prompts/classify'
import { ENTITIES_PROMPT_VERSION } from '../../ai/prompts/entities'
import { IMPACT_PROMPT_VERSION } from '../../ai/prompts/impact'
import { SUMMARY_PROMPT_VERSION } from '../../ai/prompts/summary'
import type {
  AnalysisRecordInput,
  ArticleForEnrich,
  EnrichRepository,
  EnrichResultInput,
} from './enrich.repository'
import { EnrichService } from './enrich.service'

class MemoryEnrichRepository implements EnrichRepository {
  categories = [
    { id: 1, slug: 'ai' },
    { id: 2, slug: 'models' },
  ]
  articles: ArticleForEnrich[] = []
  analyses: AnalysisRecordInput[] = []
  applied: Array<{ articleId: number; result: EnrichResultInput }> = []
  todayTokens = 0

  async listCategorySlugs() {
    return this.categories
  }
  async listArticlesForEnrich(limit: number) {
    return this.articles.slice(0, limit)
  }
  async hasOkAnalysis(
    articleId: number,
    kind: AnalysisRecordInput['kind'],
    promptVersion: string,
    inputHash: string,
  ) {
    return this.analyses.some(
      (a) =>
        a.articleId === articleId &&
        a.kind === kind &&
        a.promptVersion === promptVersion &&
        a.inputHash === inputHash &&
        a.status !== 'FAILED',
    )
  }
  async createAnalysis(record: AnalysisRecordInput) {
    this.analyses.push(record)
  }
  async markAnalysisFailed(
    articleId: number,
    kind: AnalysisRecordInput['kind'],
    model: string,
    promptVersion: string,
    inputHash: string,
    error: string,
  ) {
    this.analyses.push({
      articleId,
      kind,
      model,
      promptVersion,
      inputHash,
      output: { error },
      tokensIn: 0,
      tokensOut: 0,
      latencyMs: 0,
      status: 'FAILED',
    })
  }
  async applyEnriched(articleId: number, result: EnrichResultInput) {
    this.applied.push({ articleId, result })
    this.articles = this.articles.filter((a) => a.id !== articleId)
  }
  async tokensUsedToday() {
    return this.todayTokens
  }
}

function makeArticle(id: number, overrides: Partial<ArticleForEnrich> = {}): ArticleForEnrich {
  return {
    id,
    title: `Article ${id}`,
    language: 'en',
    contentExtract: 'Some content about AI models and OpenAI releases.',
    sourceName: 'Fixture Source',
    sourceTier: 'T1',
    defaultCategoryId: 1,
    ...overrides,
  }
}

/** 按 task 分发的确定性假 AI（无 API Key 的 CI 路径） */
function makeFakeProvider() {
  return new FakeAiProvider((req) => {
    if (req.user.includes('"task":"classify"') || req.user.includes('"task": "classify"')) {
      return { category: { slug: 'ai', confidence: 0.92 }, tags: ['llm'], language: 'en' }
    }
    if (req.user.includes('extract-entities')) {
      return {
        entities: [{ name: 'OpenAI', type: 'COMPANY' as const, relevance: 0.9 }],
      }
    }
    if (req.user.includes('impact-analysis')) {
      return {
        industry: '这一进展将加剧行业竞争并压缩跟进者的窗口期。',
        developer: '开发者可关注新接口与迁移成本，评估现有栈的适配路径。',
        futureWatch: '观察后续定价与开源动向。',
        confidence: 0.8,
      }
    }
    return {
      summary: '这是一段用于单元测试的足够长的中文摘要内容。',
      keyPoints: [{ text: '测试要点', confidence: 0.8 }],
    }
  })
}

function makeService(
  repo: MemoryEnrichRepository,
  provider = makeFakeProvider(),
  dailyLimit = 1_000_000,
) {
  return new EnrichService({
    repo,
    provider,
    budget: new TokenBudget(dailyLimit, { tokensUsedToday: async () => repo.todayTokens }),
    batchLimit: 10,
  })
}

describe('EnrichService.run', () => {
  it('完整富化：三步 AiAnalysis 落库 + 文章进入 ENRICHED（applyEnriched）', async () => {
    const repo = new MemoryEnrichRepository()
    repo.articles = [makeArticle(1)]
    const stats = await makeService(repo).run()

    expect(stats.enriched).toBe(1)
    expect(repo.applied).toHaveLength(1)
    const applied = repo.applied[0]!
    expect(applied.result.categoryId).toBe(1) // ai
    expect(applied.result.summaryShort).toContain('中文摘要')
    expect(applied.result.tags).toEqual(['llm'])
    expect(applied.result.entities[0]!.normalizedName).toBe('openai')

    const kinds = repo.analyses.map((a) => `${a.kind}@${a.promptVersion}`).sort()
    expect(kinds).toEqual(
      [
        `CLASSIFY@${CLASSIFY_PROMPT_VERSION}`,
        `ENTITIES@${ENTITIES_PROMPT_VERSION}`,
        `IMPACT@${IMPACT_PROMPT_VERSION}`,
        `SUMMARY_SHORT@${SUMMARY_PROMPT_VERSION}`,
      ].sort(),
    )
    expect(repo.analyses.every((a) => a.inputHash.length === 64)).toBe(true)
  })

  it('同输入不重复调用（成本护栏：AI 调用幂等短路）', async () => {
    const repo = new MemoryEnrichRepository()
    repo.articles = [makeArticle(1)]
    const provider = makeFakeProvider()
    const service = makeService(repo, provider)
    await service.run()
    // 模拟文章重新进入队列（如 applyEnriched 失败重试场景）
    repo.articles = [makeArticle(1)]
    const stats2 = await service.run()
    expect(stats2.skippedUnchanged).toBe(1)
    expect(provider.calls.length).toBe(4) // 仅首轮 4 次调用（classify/entities/summary/impact）
  })

  it('预算耗尽即停批（budgetStopped）', async () => {
    const repo = new MemoryEnrichRepository()
    repo.articles = [makeArticle(1), makeArticle(2)]
    const stats = await makeService(repo, makeFakeProvider(), 0).run()
    expect(stats.budgetStopped).toBe(true)
    expect(stats.enriched).toBe(0)
    expect(repo.applied).toHaveLength(0)
  })

  it('置信度低于阈值回退到来源默认分类', async () => {
    const repo = new MemoryEnrichRepository()
    repo.articles = [makeArticle(1, { defaultCategoryId: 2 })]
    const lowConfidence = new FakeAiProvider((req) => {
      if (req.user.includes('classify')) {
        return { category: { slug: 'ai', confidence: 0.2 }, tags: [], language: 'en' }
      }
      if (req.user.includes('extract-entities')) return { entities: [] }
      if (req.user.includes('impact-analysis'))
        return {
          industry: '行业影响的测试描述内容，长度满足校验要求。',
          developer: '开发者影响的测试描述内容，长度满足校验要求。',
          futureWatch: '观察后续进展。',
          confidence: 0.5,
        }
      return { summary: '这是一段足够长的中文测试摘要内容，用于低置信度分支验证。', keyPoints: [] }
    })
    await makeService(repo, lowConfidence).run()
    expect(repo.applied[0]!.result.categoryId).toBe(2) // 回退 defaultCategoryId
  })
})
