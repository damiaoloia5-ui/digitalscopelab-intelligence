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
      publishedAt: new Date('2026-09-08T08:00:00Z'),
      importanceSignals: null,
    })),
  }
}

describe('composeSkeletonSections（无 AI 诚实骨架）', () => {
  it('聚簇按总重要度排序生成六段结构，全部真实数据', () => {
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
      'READING_LIST',
    ])
    expect(sections.every((s) => s.aiGenerated === false)).toBe(true)
    expect(sections[0]!.bodyMarkdown).toContain('Event A1')
    // Phase 6.5.5：判断化——LEAD 含 Why/Importance 解释（未评分时 Awaiting analysis）
    expect(sections[0]!.bodyMarkdown).toContain('Awaiting analysis')
    // TRENDS 段未传数据时诚实占位
    expect(sections[2]!.bodyMarkdown).toContain('趋势快照待计算')
    // WATCHING：单源簇明确标注「尚未多源确认」
    expect(sections[4]!.bodyMarkdown).toContain('尚未多源确认')
  })

  it('评分聚簇的 Why 暴露因子解释（Phase 6.5.2 signals）', () => {
    const scored: BriefCluster = {
      clusterKey: 'k',
      sourceCount: 2,
      articles: [
        {
          id: 1,
          title: 'Scored event',
          url: 'https://x.example/1',
          sourceName: 'src-a',
          importanceScore: 78,
          summaryShort: null,
          publishedAt: new Date('2026-09-08T08:00:00Z'),
          importanceSignals: {
            score: 78,
            confidence: 0.35,
            factors: [
              { key: 'sourceTier', detail: 'T1', contribution: 18 },
              { key: 'multiSource', detail: '2 sources', contribution: 14 },
            ],
            aiAssessed: false,
          },
        },
      ],
    }
    const sections = composeSkeletonSections([scored])
    const top = sections.find((s) => s.kind === 'TOP_SIGNALS')!
    expect(top.bodyMarkdown).toContain('Importance 78')
    expect(top.bodyMarkdown).toContain('多源确认 2 sources')
  })

  it('空聚簇也产出完整骨架（LEAD 缺省占位不崩溃）', () => {
    const sections = composeSkeletonSections([])
    expect(sections).toHaveLength(6)
    expect(sections[0]!.kind).toBe('LEAD')
  })
})

describe('发布链 HMAC（P1-3 统一协议：Unix seconds + ${ts}:${body}）', () => {
  it('签名可验证；篡改/过期/毫秒单位拒绝', () => {
    const secret = 'test-revalidate-secret'
    const body = JSON.stringify({ type: 'brief', date: '2026-09-07' })
    const ts = Math.floor(Date.now() / 1000)
    expect(verifySignature(secret, ts, body, signPayload(secret, ts, body))).toBe(true)
    expect(verifySignature(secret, ts, body, signPayload('wrong', ts, body))).toBe(false)
    expect(verifySignature(secret, ts - 301, body, signPayload(secret, ts - 301, body))).toBe(false)
    // wrong-unit：毫秒时间戳显式拒绝
    expect(verifySignature(secret, Date.now(), body, signPayload(secret, Date.now(), body))).toBe(
      false,
    )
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
