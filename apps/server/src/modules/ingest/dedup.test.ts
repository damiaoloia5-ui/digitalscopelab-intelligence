import { describe, expect, it } from 'vitest'
import { clusterKeyOf, isNearDuplicateTitle, normalizeUrlForDedup, urlHashOf } from './dedup'

describe('normalizeUrlForDedup', () => {
  it('去掉 fragment 与跟踪参数', () => {
    expect(normalizeUrlForDedup('https://Example.com/posts/a?utm_source=rss&id=42#comments')).toBe(
      normalizeUrlForDedup('https://example.com/posts/a?id=42'),
    )
  })
  it('参数排序保证顺序无关', () => {
    expect(normalizeUrlForDedup('https://example.com/p?b=2&a=1')).toBe(
      normalizeUrlForDedup('https://example.com/p?a=1&b=2'),
    )
  })
  it('尾斜杠归一（根路径除外）', () => {
    expect(normalizeUrlForDedup('https://example.com/posts/a/')).toBe(
      normalizeUrlForDedup('https://example.com/posts/a'),
    )
  })
})

describe('urlHashOf', () => {
  it('归一化后同 URL 同 hash', () => {
    expect(urlHashOf('https://example.com/a?utm_x=1#frag')).toBe(urlHashOf('https://example.com/a'))
  })
})

describe('近重复标题判定', () => {
  it('同事件多源标题判为近重复', () => {
    expect(
      isNearDuplicateTitle(
        'OpenAI announces GPT-5 with improved reasoning',
        'OpenAI announces GPT-5 with better reasoning',
      ),
    ).toBe(true)
  })
  it('无关标题不误判', () => {
    expect(
      isNearDuplicateTitle(
        'OpenAI announces GPT-5 with improved reasoning',
        'EU parliament passes new AI act amendments',
      ),
    ).toBe(false)
  })
  it('clusterKey 为 16 位 hex', () => {
    expect(clusterKeyOf('anything')).toMatch(/^[0-9a-f]{16}$/)
  })
})
