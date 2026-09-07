import { describe, expect, it } from 'vitest'
import { hammingDistanceHex, sha256Hex, simhash64 } from './hash'

describe('sha256Hex', () => {
  it('输出稳定 64 位 hex', () => {
    expect(sha256Hex('abc')).toBe(sha256Hex('abc'))
    expect(sha256Hex('abc')).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('simhash64 + hammingDistanceHex', () => {
  it('相同文本 simhash 一致', () => {
    expect(simhash64('OpenAI releases new model')).toBe(simhash64('OpenAI releases new model'))
  })

  it('近似标题的 simhash 距离显著小于无关标题', () => {
    const base = 'OpenAI releases GPT-5 with better reasoning'
    const near = 'OpenAI releases GPT-5 with stronger reasoning'
    const far = 'European Central Bank raises interest rates again'
    const dNear = hammingDistanceHex(simhash64(base), simhash64(near))
    const dFar = hammingDistanceHex(simhash64(base), simhash64(far))
    expect(dNear).toBeLessThan(dFar)
    // 近重复的成员判定在 dedup.ts 用词元 Jaccard（短标题汉明噪声大，见其注释）
  })

  it('完全不同的标题距离大', () => {
    const a = simhash64('European Central Bank raises interest rates again')
    const b = simhash64('量子计算机在低温下实现新突破并完成纠错演示')
    expect(hammingDistanceHex(a, b)).toBeGreaterThan(10)
  })

  it('大小写与空白归一不影响结果', () => {
    expect(simhash64('Hello  World')).toBe(simhash64('hello world'))
  })
})
