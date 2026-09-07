/**
 * OpenAI 兼容 Provider（chat/completions + response_format=json_object）。
 * 适用于任何兼容端点（含网关）；业务代码不感知具体供应商。
 */
import type { z } from 'zod'
import {
  AiValidationError,
  type AiCompletionRequest,
  type AiCompletionResult,
  type AiProvider,
} from './provider'
import type { AiProviderConfig } from './provider'

const MAX_ATTEMPTS = 3 // 首次 + 2 次重试（TECHNICAL_ARCHITECTURE §6.4）

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string } }>
  usage?: { prompt_tokens?: number; completion_tokens?: number }
}

function parseJsonContent(content: string): unknown {
  const trimmed = content.trim()
  const withoutFence = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()
  try {
    return JSON.parse(withoutFence)
  } catch {
    throw new AiValidationError('response is not valid JSON')
  }
}

export class OpenAiCompatibleProvider implements AiProvider {
  readonly model: string
  private readonly endpoint: string
  private readonly config: AiProviderConfig

  constructor(config: AiProviderConfig) {
    this.config = config
    this.model = config.model
    this.endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`
  }

  async completeJson<T>(
    req: AiCompletionRequest,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  ): Promise<AiCompletionResult<T>> {
    let lastError: unknown
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const startedAt = Date.now()
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), this.config.timeoutMs)
      let res: Response
      try {
        res = await (this.config.fetchImpl ?? fetch)(this.endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${this.config.apiKey}`,
          },
          body: JSON.stringify({
            model: this.model,
            messages: [
              { role: 'system', content: req.system },
              { role: 'user', content: req.user },
            ],
            temperature: req.temperature ?? 0.2,
            max_tokens: req.maxTokens ?? this.config.maxOutputTokens,
            response_format: { type: 'json_object' },
          }),
        })
      } finally {
        clearTimeout(timer)
      }

      // 429/5xx 可重试；4xx（鉴权/参数）立即失败
      if (res.status === 429 || res.status >= 500) {
        lastError = new Error(`provider http ${res.status}`)
        if (attempt < MAX_ATTEMPTS) {
          await new Promise((r) => setTimeout(r, attempt * 800))
          continue
        }
        throw lastError
      }
      if (!res.ok) {
        throw new Error(`provider http ${res.status}: ${(await res.text()).slice(0, 200)}`)
      }

      const payload = (await res.json()) as ChatCompletionResponse
      const content = payload.choices?.[0]?.message?.content
      if (!content) {
        lastError = new AiValidationError('empty completion content')
        if (attempt < MAX_ATTEMPTS) continue
        throw lastError
      }

      const parsed = schema.safeParse(parseJsonContent(content))
      if (!parsed.success) {
        lastError = new AiValidationError(
          parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
        )
        if (attempt < MAX_ATTEMPTS) continue
        throw lastError
      }

      return {
        data: parsed.data,
        model: this.model,
        tokensIn: payload.usage?.prompt_tokens ?? 0,
        tokensOut: payload.usage?.completion_tokens ?? 0,
        latencyMs: Date.now() - startedAt,
        retried: attempt > 1,
      }
    }
    throw lastError ?? new AiValidationError('unreachable')
  }
}
