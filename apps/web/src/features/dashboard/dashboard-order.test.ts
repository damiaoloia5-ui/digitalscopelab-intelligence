import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const __dirname = dirname(fileURLToPath(import.meta.url))

/**
 * Round-2 §20/§33：公开首页层级契约（用户优先）。
 * 顺序必须是：今日要点 → 趋势变化（主区块）→ Wire/信号流 → …… → 系统状态/DSTI（页尾）。
 * 结构测试钉住 JSX 区块顺序，防止后续改动把系统指标重新推回首屏。
 */
const source = readFileSync(join(__dirname, 'dashboard-view.tsx'), 'utf8')

function blockIndex(marker: string): number {
  const index = source.indexOf(marker)
  expect(index, `dashboard-view.tsx 缺少区块标记：${marker}`).toBeGreaterThanOrEqual(0)
  return index
}

describe('Dashboard 用户优先层级（§20）', () => {
  it('今日要点在最前，系统/DSTI 轨道在最后', () => {
    const lead = blockIndex('今日要点：真实聚簇头名')
    const trend = blockIndex('§20 用户优先层级：趋势变化紧随今日要点')
    const wire = blockIndex('Intelligence Wire——编号电报流')
    const system = blockIndex('§20：系统状态 + DSTI 校准态下移至页尾')
    expect(lead).toBeLessThan(trend)
    expect(trend).toBeLessThan(wire)
    expect(wire).toBeLessThan(system)
  })

  it('趋势已从侧栏 rail 移除（不再重复渲染）', () => {
    // 侧栏区域不应再有第二个 trendRail 渲染块
    const occurrences = source.match(/dict\.dashboard\.trendRail/g) ?? []
    expect(occurrences.length).toBe(2) // 主区块 aria-label + kicker，各一次
  })
})
