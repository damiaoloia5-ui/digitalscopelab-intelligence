import { describe, expect, it } from 'vitest'
import { TokenBudget } from './budget'

describe('TokenBudget', () => {
  it('未达限额时可支出', async () => {
    const budget = new TokenBudget(1000, { tokensUsedToday: async () => 200 })
    await expect(budget.canSpend()).resolves.toBe(true)
  })

  it('达到限额后拒绝支出', async () => {
    const budget = new TokenBudget(1000, { tokensUsedToday: async () => 900 })
    await expect(budget.canSpend()).resolves.toBe(true)
    budget.record(50, 50)
    await expect(budget.canSpend()).resolves.toBe(false)
  })

  it('本地累计计入 used', () => {
    const budget = new TokenBudget(1000, { tokensUsedToday: async () => 0 })
    budget.record(30, 20)
    expect(budget.used()).toBe(50)
    expect(budget.limit).toBe(1000)
  })
})
