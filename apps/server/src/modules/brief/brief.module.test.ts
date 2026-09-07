import { describe, expect, it } from 'vitest'
import { composeSkeletonSections, type BriefCluster } from './composer'
import { signPayload, verifySignature } from '../../lib/webhook'
import { ImpactOutputSchema } from '../../ai/prompts/impact'

function cluster(key: string, titles: string[], importance = 50): BriefCluster {
  return {
    clusterKey: key,
    sourceCount: new Set(titles).size,
    articles: titles.map((title, i) => ({
      id: i + 1,
      title,
      url: `https://x.example/${key}/${i}`,
      sourceName: `src-${i}`,
      importanceScore: importance,
      summaryShort: null,
    })),
  }
}

describe('composeSkeletonSections（无 AI 诚实骨架）', () => {
  it('聚簇按总重要度排序生成五段结构，全部真实数据', () => {
    const sections = composeSkeletonSections([
      cluster('a', ['Event A1', 'Event A2'], 80),
      cluster('b', ['Event B1'], 10),
    ])
    expect(sections.map((s) => s.kind)).toEqual([
      'LEAD',
      'TOP_SIGNALS',
      'INDUSTRY_IMPACT',
      'DEVELOPER_IMPACT',
      'FUTURE_WATCH',
    ])
    expect(sections.every((s) => s.aiGenerated === false)).toBe(true)
    expect(sections[0]!.bodyMarkdown).toContain('Event A1')
    expect(sections[2]!.bodyMarkdown).toContain('编辑补充')
  })

  it('空聚簇也产出完整骨架（LEAD 缺省占位不崩溃）', () => {
    const sections = composeSkeletonSections([])
    expect(sections).toHaveLength(5)
    expect(sections[0]!.kind).toBe('LEAD')
  })
})

describe('发布链 HMAC', () => {
  it('签名可验证；篡改/过期拒绝', () => {
    const secret = 'test-revalidate-secret'
    const body = JSON.stringify({ type: 'brief', date: '2026-09-07' })
    const ts = Date.now()
    expect(verifySignature(secret, ts, body, signPayload(secret, ts, body))).toBe(true)
    expect(verifySignature(secret, ts, body, signPayload('wrong', ts, body))).toBe(false)
    expect(
      verifySignature(secret, ts - 10 * 60_000, body, signPayload(secret, ts - 10 * 60_000, body)),
    ).toBe(false)
  })
})

describe('ImpactOutputSchema', () => {
  it('四字段齐全且长度受限', () => {
    const ok = ImpactOutputSchema.safeParse({
      industry: '行业影响分析的中文描述内容。',
      developer: '开发者影响分析的中文描述内容。',
      futureWatch: '观察后续价格与开源动向。',
      confidence: 0.8,
    })
    expect(ok.success).toBe(true)
    expect(
      ImpactOutputSchema.safeParse({
        industry: '短',
        developer: 'x'.repeat(10),
        futureWatch: 'y',
        confidence: 2,
      }).success,
    ).toBe(false)
  })
})
