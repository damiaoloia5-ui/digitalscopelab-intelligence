import { describe, expect, it } from 'vitest'

import { IMPORTANCE_MODEL_VERSION, scoreImportance } from './importance'

/** Phase 6.5.2：判断层契约——可解释、可复现、诚实（无 AI 也有分且置信度低） */

const now = new Date('2026-09-08T12:00:00Z')

describe('scoreImportance', () => {
  it('单源 T2 + 新鲜 + 无 AI：基线可用分、低置信度、aiAssessed=false', () => {
    const r = scoreImportance({
      sourceTier: 'T2',
      sourceCount: 1,
      publishedAt: new Date('2026-09-08T09:00:00Z'),
      now,
    })
    // base20 + tier10 + multi0 + recency20(3h<6h) + ai0 = 50
    expect(r.score).toBe(50)
    expect(r.confidence).toBe(0.35)
    expect(r.aiAssessed).toBe(false)
    expect(r.modelVersion).toBe(IMPORTANCE_MODEL_VERSION)
  })

  it('T1 官方源 + 3 源确认 + 极新 + AI 置信 0.9：高分高置信', () => {
    const r = scoreImportance({
      sourceTier: 'T1',
      sourceCount: 3,
      publishedAt: new Date('2026-09-08T11:00:00Z'),
      now,
      aiConfidence: 0.9,
    })
    // 20+18+22+20+27=107 → clamp 100
    expect(r.score).toBe(100)
    expect(r.confidence).toBeGreaterThan(0.7)
    expect(r.aiAssessed).toBe(true)
  })

  it('多源确认是主要加分项且绝不虚标（1 source = 0 分贡献）', () => {
    const single = scoreImportance({ sourceTier: 'T1', sourceCount: 1, publishedAt: now, now })
    const multi3 = scoreImportance({ sourceTier: 'T1', sourceCount: 3, publishedAt: now, now })
    const singleMulti = single.factors.find((f) => f.key === 'multiSource')!
    expect(singleMulti.contribution).toBe(0)
    expect(singleMulti.detail).toBe('1 source')
    expect(multi3.score - single.score).toBe(22)
    expect(multi3.factors.find((f) => f.key === 'multiSource')!.detail).toBe('3 sources')
  })

  it('时效衰减单调（6h/24h/3d/7d）', () => {
    const at = (hours: number) => new Date(now.getTime() - hours * 3_600_000)
    const scores = [3, 12, 48, 168].map(
      (h) => scoreImportance({ sourceTier: 'T2', sourceCount: 1, publishedAt: at(h), now }).score,
    )
    expect(scores[0]!).toBeGreaterThan(scores[1]!)
    expect(scores[1]!).toBeGreaterThan(scores[2]!)
    expect(scores[2]!).toBeGreaterThan(scores[3]!)
  })

  it('解释可读：reason 由活跃因子拼接，含原始取值', () => {
    const r = scoreImportance({
      sourceTier: 'T1',
      sourceCount: 2,
      publishedAt: new Date('2026-09-08T10:00:00Z'),
      now,
      aiConfidence: 0.8,
    })
    expect(r.reason).toContain('sourceTier:T1')
    expect(r.reason).toContain('multiSource:2 sources')
    expect(r.reason).toContain('aiConfidence:0.80')
    // factors 完整（含 base 与 v3 修饰因子），供 UI 展示「为什么是这个分」；
    // promoPenalty 仅在 promoLike=true 时入列
    expect(r.factors.map((f) => f.key)).toEqual([
      'base',
      'sourceTier',
      'multiSource',
      'recency',
      'aiConfidence',
      'techRelevance',
    ])
  })

  it('AI 置信度越界被夹取 [0,1]', () => {
    const r = scoreImportance({
      sourceTier: 'T2',
      sourceCount: 1,
      publishedAt: now,
      now,
      aiConfidence: 1.7,
    })
    expect(r.factors.find((f) => f.key === 'aiConfidence')!.contribution).toBe(30)
  })

  it('V0.14 #5：reliabilityScore 缩放来源层级因子（T1×r80 → 14，四舍五入）', () => {
    const r = scoreImportance({
      sourceTier: 'T1',
      sourceReliability: 80,
      sourceCount: 1,
      publishedAt: now,
      now,
    })
    const tier = r.factors.find((f) => f.key === 'sourceTier')!
    expect(tier.contribution).toBe(14)
    expect(tier.detail).toBe('T1 × r80')
    expect(r.reason).toContain('T1 × r80')
  })

  it('reliabilityScore 未配置（null）不缩放；越界夹取 [0,100]', () => {
    const noReliability = scoreImportance({
      sourceTier: 'T1',
      sourceReliability: null,
      sourceCount: 1,
      publishedAt: now,
      now,
    })
    expect(noReliability.factors.find((f) => f.key === 'sourceTier')!.contribution).toBe(18)
    expect(noReliability.factors.find((f) => f.key === 'sourceTier')!.detail).toBe('T1')

    const over = scoreImportance({
      sourceTier: 'T2',
      sourceReliability: 250,
      sourceCount: 1,
      publishedAt: now,
      now,
    })
    // 250 → 100：T2 不缩放
    expect(over.factors.find((f) => f.key === 'sourceTier')!.contribution).toBe(10)
    const under = scoreImportance({
      sourceTier: 'T2',
      sourceReliability: -30,
      sourceCount: 1,
      publishedAt: now,
      now,
    })
    // -30 → 0：层级因子归零（低可靠源不应白拿层级分）
    expect(under.factors.find((f) => f.key === 'sourceTier')!.contribution).toBe(0)
  })

  it('模型版本线 v3（科技相关性接入后口径变更可追溯）', () => {
    expect(IMPORTANCE_MODEL_VERSION).toBe('heuristic-v3')
  })

  it('v3 缺省输入（无相关性/无 promo）与 v2 分数完全一致——向后兼容回归门', () => {
    const legacy = scoreImportance({
      sourceTier: 'T1',
      sourceCount: 3,
      publishedAt: new Date('2026-09-08T11:00:00Z'),
      now,
      aiConfidence: 0.9,
    })
    expect(legacy.score).toBe(100)
    const tech = legacy.factors.find((f) => f.key === 'techRelevance')!
    expect(tech.contribution).toBe(0)
    expect(legacy.factors.find((f) => f.key === 'promoPenalty')).toBeUndefined()
  })

  it('v3 科技相关性 ×0.25：压分因子以负贡献入列且进 reason', () => {
    // base20 + tier18 + recency20 + ai0 = 58 → capped 58 → ×0.25 = 15（round 14.5）
    const r = scoreImportance({
      sourceTier: 'T1',
      sourceCount: 1,
      publishedAt: new Date('2026-09-08T09:00:00Z'),
      now,
      techRelevance: 0.25,
      techReason: 'off-topic:wildlife',
    })
    expect(r.score).toBe(15)
    const tech = r.factors.find((f) => f.key === 'techRelevance')!
    expect(tech.contribution).toBe(15 - 58)
    expect(tech.detail).toContain('tech ×0.25 (off-topic:wildlife)')
    expect(r.reason).toContain('techRelevance:tech ×0.25')
  })

  it('v3 边界类目 ×0.6 中档压分', () => {
    const r = scoreImportance({
      sourceTier: 'T1',
      sourceCount: 1,
      publishedAt: new Date('2026-09-08T09:00:00Z'),
      now,
      techRelevance: 0.6,
    })
    // 58 → round(58 × 0.6) = 35
    expect(r.score).toBe(35)
  })

  it('v3 活动宣传稿固定 −15，且不跌破 0', () => {
    const base = scoreImportance({
      sourceTier: 'T2',
      sourceCount: 1,
      publishedAt: new Date('2026-09-08T09:00:00Z'),
      now,
    })
    const promo = scoreImportance({
      sourceTier: 'T2',
      sourceCount: 1,
      publishedAt: new Date('2026-09-08T09:00:00Z'),
      now,
      promoLike: true,
    })
    // 50 − 15 = 35
    expect(promo.score).toBe(base.score - 15)
    expect(promo.factors.find((f) => f.key === 'promoPenalty')!.contribution).toBe(-15)

    const floored = scoreImportance({
      sourceTier: 'T3',
      sourceCount: 1,
      publishedAt: new Date('2026-09-01T00:00:00Z'),
      now,
      promoLike: true,
    })
    expect(floored.score).toBeGreaterThanOrEqual(0)
  })

  it('v3 乘数与惩罚叠加并 clamp [0,100]；乘数越界夹取 [0.25,1]', () => {
    const both = scoreImportance({
      sourceTier: 'T1',
      sourceCount: 3,
      publishedAt: new Date('2026-09-08T11:00:00Z'),
      now,
      aiConfidence: 0.9,
      techRelevance: 0.25,
      promoLike: true,
    })
    // 加分和 107 → capped 100 → ×0.25 = 25 → −15 = 10
    expect(both.score).toBe(10)
    expect(both.factors.map((f) => f.key)).toEqual([
      'base',
      'sourceTier',
      'multiSource',
      'recency',
      'aiConfidence',
      'techRelevance',
      'promoPenalty',
    ])

    const overMult = scoreImportance({
      sourceTier: 'T2',
      sourceCount: 1,
      publishedAt: now,
      now,
      techRelevance: 2,
    })
    expect(overMult.factors.find((f) => f.key === 'techRelevance')!.detail).toContain('×1')
    const underMult = scoreImportance({
      sourceTier: 'T2',
      sourceCount: 1,
      publishedAt: now,
      now,
      techRelevance: 0.01,
    })
    expect(underMult.factors.find((f) => f.key === 'techRelevance')!.detail).toContain('×0.25')
  })
})
