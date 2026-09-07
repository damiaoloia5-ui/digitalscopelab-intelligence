import type { z } from 'zod'
import { OpenAiCompatibleProvider } from './openai-compatible.provider'

export interface AiCompletionRequest {
  system: string
  user: string
  maxTokens?: number
  temperature?: number
}

export interface AiCompletionResult<T> {
  data: T
  model: string
  tokensIn: number
  tokensOut: number
  latencyMs: number
  retried: boolean
}

/**
 * AI Provider 抽象（INT-006：不绑定供应商，业务代码只依赖此接口）。
 * 实现方负责 JSON 解析与 zod 校验（校验失败按约定重试后抛错）。
 */
export interface AiProvider {
  readonly model: string
  completeJson<T>(
    req: AiCompletionRequest,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  ): Promise<AiCompletionResult<T>>
}

export class AiNotConfiguredError extends Error {
  constructor() {
    super('AI provider is not configured (AI_BASE_URL / AI_API_KEY / AI_MODEL)')
    this.name = 'AiNotConfiguredError'
  }
}

export class AiValidationError extends Error {
  constructor(detail: string) {
    super(`AI output failed validation: ${detail}`)
    this.name = 'AiValidationError'
  }
}

export interface AiProviderConfig {
  baseUrl: string
  apiKey: string
  model: string
  timeoutMs: number
  maxOutputTokens: number
  fetchImpl?: typeof fetch
}

/** 从环境值构造 Provider；缺配置抛 AiNotConfiguredError（由调用方决定降级策略）。 */
export function createAiProvider(config: AiProviderConfig | null): AiProvider {
  if (!config || !config.baseUrl || !config.apiKey || !config.model)
    throw new AiNotConfiguredError()
  return new OpenAiCompatibleProvider(config)
}

export type { OpenAiCompatibleProvider }
