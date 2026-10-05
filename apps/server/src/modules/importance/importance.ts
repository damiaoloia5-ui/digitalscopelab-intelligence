/**
 * Importance 判断引擎 v3（W1-C2 · Wave 1 信任修复：科技相关性接入）。
 *
 * 确定性五因子 + 两修饰（全部来自现有数据，可解释、可测试、零 AI）：
 * 1. 来源层级——T1（官方源）+18 / T2（高质量媒体）+10 / T3 +4；
 *    源配置了 reliabilityScore（0–100）时按比例缩放本因子（T1×r80 → 14），
 *    未配置（null）不缩放——运营观察期数据逐步生效，不强制回填
 * 2. 多源确认——独立来源数 2 家 +14、≥3 家 +22（1 家为 0；诚实：绝不虚标 multi-source）
 * 3. 时效衰减——<6h +20 / <24h +14 / <3d +8 / 更早 +0
 * 4. AI 影响置信——已 enrich 的 IMPACT confidence ∈ [0,1] 贡献 ×30（未分析为 0，不臆造）
 *
 * 修饰（v3 新增，作用于加分和的封顶值）：
 * 5. 科技相关性乘数——classifyArticle 输出 ×1 / ×0.6（边界无科技信号）/ ×0.25（离题）；
 *    修饰因子 contribution 记录缩放前后差值（负值），供 UI 解释「为什么被压分」
 * 6. 活动宣传稿减分——promoLike 标题固定 −15（主办方活动/自我宣传稿不占头条位）
 *
 * 基线 20；加分和先 clamp [0,100] 再乘相关性、再减宣传惩罚，最终仍 clamp [0,100]。
 * 未提供修饰输入时（缺省 mult=1 / promo=false）分数与 v2 完全一致——向后兼容。
 */

export const IMPORTANCE_MODEL_VERSION = 'heuristic-v3'

export type SourceTierCode = 'T1' | 'T2' | 'T3'

export interface ImportanceFactor {
  key:
    | 'sourceTier'
    | 'multiSource'
    | 'recency'
    | 'aiConfidence'
    | 'base'
    | 'techRelevance'
    | 'promoPenalty'
  /** 原始取值（供 UI 展示，如 "T1" / "3 sources" / "0.82"） */
  detail: string
  contribution: number
}

export interface ImportanceSignals {
  modelVersion: string
  score: number
  confidence: number
  factors: ImportanceFactor[]
  /** 产品级解释（短语拼接，非内部推理） */
  reason: string
  evaluatedAt: string
  aiAssessed: boolean
}

export interface ScoreInput {
  sourceTier: SourceTierCode
  /** 源可靠性评分 0–100（Source.reliabilityScore；null=未评定，不缩放） */
  sourceReliability?: number | null
  sourceCount: number
  publishedAt: Date
  now?: Date
  aiConfidence?: number | null
  /** 科技相关性乘数（classifyArticle.techRelevance；缺省 1=不修饰） */
  techRelevance?: number
  /** 分类器解释（并入 techRelevance 因子 detail，供审计/UI） */
  techReason?: string
  /** 主办方活动宣传稿特征（classifyArticle.promoLike；缺省 false） */
  promoLike?: boolean
}

const TIER_POINTS: Record<SourceTierCode, number> = { T1: 18, T2: 10, T3: 4 }
const HOUR_MS = 3_600_000
const PROMO_PENALTY = 15

export function scoreImportance(input: ScoreInput): ImportanceSignals {
  const now = input.now ?? new Date()
  const factors: ImportanceFactor[] = [{ key: 'base', detail: 'baseline', contribution: 20 }]

  const tierPoints = TIER_POINTS[input.sourceTier] ?? 4
  const reliability =
    typeof input.sourceReliability === 'number'
      ? Math.min(100, Math.max(0, input.sourceReliability))
      : null
  const tierContribution =
    reliability === null ? tierPoints : Math.round(tierPoints * (reliability / 100))
  factors.push({
    key: 'sourceTier',
    detail:
      reliability === null ? input.sourceTier : `${input.sourceTier} × r${Math.round(reliability)}`,
    contribution: tierContribution,
  })

  const multi = input.sourceCount >= 3 ? 22 : input.sourceCount === 2 ? 14 : 0
  factors.push({
    key: 'multiSource',
    detail: `${input.sourceCount} source${input.sourceCount === 1 ? '' : 's'}`,
    contribution: multi,
  })

  const ageH = (now.getTime() - input.publishedAt.getTime()) / HOUR_MS
  const recency = ageH < 6 ? 20 : ageH < 24 ? 14 : ageH < 72 ? 8 : 0
  factors.push({
    key: 'recency',
    detail: `${Math.max(0, Math.round(ageH))}h old`,
    contribution: recency,
  })

  const ai =
    typeof input.aiConfidence === 'number' ? Math.min(1, Math.max(0, input.aiConfidence)) : null
  factors.push({
    key: 'aiConfidence',
    detail: ai === null ? 'awaiting' : ai.toFixed(2),
    contribution: ai === null ? 0 : Math.round(ai * 30),
  })

  // ---- v3 修饰：先封顶加分和，再乘相关性、减宣传惩罚 ----
  const rawScore = factors.reduce((sum, f) => sum + f.contribution, 0)
  const capped = Math.min(100, Math.max(0, rawScore))

  const techMult =
    typeof input.techRelevance === 'number' ? Math.min(1, Math.max(0.25, input.techRelevance)) : 1
  const scaled = Math.round(capped * techMult)
  factors.push({
    key: 'techRelevance',
    detail:
      input.techReason === undefined || input.techReason === ''
        ? `tech ×${techMult}`
        : `tech ×${techMult} (${input.techReason})`,
    contribution: scaled - capped,
  })

  const promoPenaltyApplied = input.promoLike === true ? Math.min(PROMO_PENALTY, scaled) : 0
  if (promoPenaltyApplied > 0 || input.promoLike === true) {
    factors.push({
      key: 'promoPenalty',
      detail: input.promoLike === true ? 'event promo' : '',
      contribution: -promoPenaltyApplied,
    })
  }

  const score = Math.min(100, Math.max(0, scaled - promoPenaltyApplied))

  // 置信度：启发式 0.35；有 AI 影响分析时 0.6 + 数据完备度（多源）上限 0.9
  const confidence = ai === null ? 0.35 : Math.min(0.9, 0.6 + (multi > 0 ? 0.15 : 0) + ai * 0.15)

  // v3：负贡献因子（压分）同样进 reason——「为什么这个分数」必须能解释降权
  const active = factors.filter((f) => f.key !== 'base' && f.contribution !== 0)
  const reason = active.map((f) => `${f.key}:${f.detail}`).join(' · ')

  return {
    modelVersion: IMPORTANCE_MODEL_VERSION,
    score,
    confidence: Math.round(confidence * 100) / 100,
    factors,
    reason,
    evaluatedAt: now.toISOString(),
    aiAssessed: ai !== null,
  }
}
