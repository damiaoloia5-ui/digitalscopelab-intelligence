import { z } from 'zod'

export const IMPACT_PROMPT_VERSION = 'imp-2026.09.1'

/** 影响分析输出：行业影响 / 开发者影响 / 前瞻观察（简体中文生成）。 */
export const ImpactOutputSchema = z.object({
  industry: z.string().min(10).max(400),
  developer: z.string().min(10).max(400),
  futureWatch: z.string().min(4).max(240),
  confidence: z.number().min(0).max(1),
})

export type ImpactOutput = z.infer<typeof ImpactOutputSchema>

export interface ImpactInput {
  title: string
  excerpt: string
  sourceName: string
}

export function buildImpactPrompt(input: ImpactInput): { system: string; user: string } {
  return {
    system:
      'You are an intelligence analyst writing impact assessments in Simplified Chinese for a tech intelligence platform. ' +
      'Assess implications faithfully from the input only; never invent facts. Respond with JSON only.',
    user: JSON.stringify({
      task: 'impact-analysis',
      note: '全部字段用简体中文',
      article: {
        title: input.title,
        source: input.sourceName,
        excerpt: input.excerpt.slice(0, 2000),
      },
      outputFormat: {
        industry: '对行业/竞争格局的影响（≤200 字）',
        developer: '对开发者/工程实践的影响（≤200 字）',
        futureWatch: '值得后续观察的一点（≤80 字）',
        confidence: '0..1',
      },
    }),
  }
}
