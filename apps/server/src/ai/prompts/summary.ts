import { z } from 'zod'

export const SUMMARY_PROMPT_VERSION = 'sum-2026.09.1'

/**
 * 摘要语言：简体中文（PRODUCT_PLAN §11——中文要点摘要是核心价值，
 * 属「AI 生成」而非机器翻译，UI 以 AIBadge 标注溯源）。
 */
export const SummaryOutputSchema = z.object({
  summary: z.string().min(20).max(600),
  keyPoints: z
    .array(z.object({ text: z.string().min(4).max(160), confidence: z.number().min(0).max(1) }))
    .max(6)
    .default([]),
})

export type SummaryOutput = z.infer<typeof SummaryOutputSchema>

export interface SummaryInput {
  title: string
  excerpt: string
  sourceName: string
  language: string
}

export function buildSummaryPrompt(input: SummaryInput): { system: string; user: string } {
  return {
    system:
      'You write concise intelligence briefings in Simplified Chinese for a tech intelligence platform. ' +
      'Summarize faithfully; never invent facts beyond the input. Respond with JSON only.',
    user: JSON.stringify({
      task: 'summarize',
      note: 'summary 与 keyPoints 均用简体中文；原文为外文时是生成式要点概括而非逐句翻译',
      article: {
        title: input.title,
        source: input.sourceName,
        language: input.language,
        excerpt: input.excerpt.slice(0, 3000),
      },
      outputFormat: {
        summary: '2-3 句简体中文摘要（≤300 字）',
        keyPoints: [{ text: '要点（≤80 字）', confidence: '0..1' }],
      },
    }),
  }
}
