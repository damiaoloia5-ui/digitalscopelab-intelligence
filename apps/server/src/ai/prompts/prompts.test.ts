import { describe, expect, it } from 'vitest'
import { ClassifyOutputSchema, buildClassifyPrompt } from './classify'
import { EntitiesOutputSchema, buildEntitiesPrompt, normalizeEntityName } from './entities'
import { SummaryOutputSchema, buildSummaryPrompt } from './summary'

describe('ClassifyOutputSchema', () => {
  it('接受合法输出并给 tags 默认值', () => {
    const parsed = ClassifyOutputSchema.parse({
      category: { slug: 'ai', confidence: 0.8 },
      language: 'en',
    })
    expect(parsed.tags).toEqual([])
  })
  it('拒绝非法 slug / 超界置信度', () => {
    expect(
      ClassifyOutputSchema.safeParse({ category: { slug: 'AI!', confidence: 0.8 } }).success,
    ).toBe(false)
    expect(
      ClassifyOutputSchema.safeParse({ category: { slug: 'ai', confidence: 1.5 } }).success,
    ).toBe(false)
  })
})

describe('EntitiesOutputSchema + normalizeEntityName', () => {
  it('类型枚举受限', () => {
    expect(
      EntitiesOutputSchema.safeParse({ entities: [{ name: 'X', type: 'PLANET', relevance: 0.5 }] })
        .success,
    ).toBe(false)
  })
  it('全半角归一 + 小写 + 压缩空白', () => {
    expect(normalizeEntityName('　OpenAI　 ')).toBe('openai')
    expect(normalizeEntityName('ＯｐｅｎＡＩ Lab')).toBe('openai lab')
  })
})

describe('SummaryOutputSchema', () => {
  it('摘要长度约束（20–600）', () => {
    expect(SummaryOutputSchema.safeParse({ summary: 'x'.repeat(10) }).success).toBe(false)
    expect(
      SummaryOutputSchema.safeParse({ summary: '这是一段足够长的中文摘要内容，用于验证长度约束。' })
        .success,
    ).toBe(true)
  })
})

describe('prompt 构建器', () => {
  it('分类 prompt 携带允许的 slug 列表与文章摘要', () => {
    const prompt = buildClassifyPrompt({
      title: 't',
      excerpt: 'e'.repeat(2000),
      categorySlugs: ['ai', 'models'],
    })
    expect(prompt.user).toContain('"ai"')
    expect(prompt.user).not.toContain('e'.repeat(1000)) // 摘要截断
  })
  it('实体/摘要 prompt 为合法 JSON 字符串', () => {
    expect(() => JSON.parse(buildEntitiesPrompt({ title: 't', excerpt: 'e' }).user)).not.toThrow()
    expect(() =>
      JSON.parse(
        buildSummaryPrompt({ title: 't', excerpt: 'e', sourceName: 's', language: 'en' }).user,
      ),
    ).not.toThrow()
  })
})
