import { describe, expect, it } from 'vitest'

import { classifyArticle } from './classify'

/**
 * W1-C2：确定性科技相关性分类器契约——零 AI、可复现、词表边界防误伤。
 * 用例含产品化审计的真实翻车样本（野生动物纪录片霸榜、主办方活动宣传稿）。
 */

describe('classifyArticle', () => {
  it('审计真实样本：野生动物纪录片（边界类目）→ ×0.25', () => {
    const r = classifyArticle({
      title: "Lions and cheetahs and chimps, oh my: a spotlight on Africa's wildlife",
      categorySlug: 'science-research',
    })
    expect(r.techRelevance).toBe(0.25)
    expect(r.reason).toContain('off-topic:wildlife')
  })

  it('非科技词命中优先于类目（错挂科技类目的离题内容救不回）', () => {
    const r = classifyArticle({
      title: 'A new documentary series about deep sea creatures',
      categorySlug: 'ai',
    })
    expect(r.techRelevance).toBe(0.25)
  })

  it('核心科技类目 + 正常标题 → ×1', () => {
    const r = classifyArticle({
      title: 'New release improves incremental compile times',
      categorySlug: 'dev-tools',
    })
    expect(r.techRelevance).toBe(1)
    expect(r.reason).toBe('category:dev-tools')
  })

  it('边界类目（science-research）需标题科技词背书：命中 → ×1', () => {
    const r = classifyArticle({
      title: 'Quantum error correction passes a key milestone',
      categorySlug: 'science-research',
    })
    expect(r.techRelevance).toBe(1)
    expect(r.reason).toContain('borderline+tech:quantum')
  })

  it('边界类目无科技信号 → ×0.6 中档（不误杀，仅降权）', () => {
    const r = classifyArticle({
      title: 'A long read about how cities changed after the pandemic',
      categorySlug: 'science-research',
    })
    expect(r.techRelevance).toBe(0.6)
  })

  it('类目缺失（null）按边界处理', () => {
    const r = classifyArticle({ title: 'Weekly digest of interesting essays', categorySlug: null })
    expect(r.techRelevance).toBe(0.6)
  })

  it('未知类目（未登记 slug）保守中档；科技词可背书满档', () => {
    const mid = classifyArticle({ title: 'Notes from a field study', categorySlug: 'culture' })
    expect(mid.techRelevance).toBe(0.6)
    const tech = classifyArticle({
      title: 'A startup raises funding to build robotics hardware',
      categorySlug: 'culture',
    })
    expect(tech.techRelevance).toBe(1)
  })

  it('词边界防误命中：子串不算（said 不含 ai、maintenance 不含 ai 词元）', () => {
    const r = classifyArticle({
      title: 'He said the maintenance schedule is done',
      categorySlug: null,
    })
    expect(r.techRelevance).toBe(0.6)
  })

  it('主办方活动宣传稿特征 → promoLike=true（审计样本：Disrupt side event）', () => {
    const r = classifyArticle({
      title: 'How to get the most out of your side event at TechCrunch Disrupt 2026',
      categorySlug: 'business',
    })
    expect(r.promoLike).toBe(true)
    // 活动宣传稿本身仍是科技商业内容——相关性不受 promo 影响，降分交由评分层
    expect(r.techRelevance).toBe(1)
  })

  it('promo 词表保守：正常报道不误伤', () => {
    const r = classifyArticle({
      title: 'Chip export controls disrupt supply chains across the industry',
      categorySlug: 'infra-chips',
    })
    expect(r.promoLike).toBe(false)
    // "disrupt" 单词不触发；只有 "techcrunch disrupt" 事件专名触发
    expect(r.techRelevance).toBe(1)
  })

  it('确定性：同输入恒同输出', () => {
    const input = {
      title: 'Open source maintainers warn about vulnerability disclosure',
      categorySlug: 'open-source',
    } as const
    expect(classifyArticle(input)).toEqual(classifyArticle(input))
  })
})
