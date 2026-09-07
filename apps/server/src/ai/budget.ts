/** 每日 token 预算护栏（PRODUCT_PLAN §6.4：超限自动降级并记录 Job 统计）。 */
export interface BudgetSource {
  /** 今日已消耗 tokens（AiAnalysis 聚合，由仓储实现） */
  tokensUsedToday(): Promise<number>
}

export class TokenBudget {
  private spent = 0

  constructor(
    private readonly dailyLimit: number,
    private readonly source: BudgetSource,
  ) {}

  used(): number {
    return this.spent
  }

  async canSpend(): Promise<boolean> {
    return (await this.source.tokensUsedToday()) + this.spent < this.dailyLimit
  }

  /** 记录一次调用消耗（本地累计避免每笔都查库） */
  record(tokensIn: number, tokensOut: number): void {
    this.spent += tokensIn + tokensOut
  }

  get limit(): number {
    return this.dailyLimit
  }
}
