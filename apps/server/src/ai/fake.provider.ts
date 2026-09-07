import type { z } from 'zod'
import type { AiCompletionRequest, AiCompletionResult, AiProvider } from './provider'

/**
 * 测试替身（仅供 vitest / 本地演示注入；禁止进入生产装配路径）。
 * respond 返回「预校验对象」，FakeProvider 会照走 zod 校验以复现真实校验行为。
 */
export class FakeAiProvider implements AiProvider {
  readonly model = 'fake-model'
  readonly calls: AiCompletionRequest[] = []

  constructor(private readonly respond: (req: AiCompletionRequest) => unknown) {}

  async completeJson<T>(
    req: AiCompletionRequest,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  ): Promise<AiCompletionResult<T>> {
    this.calls.push(req)
    const parsed = schema.safeParse(this.respond(req))
    if (!parsed.success)
      throw new Error(`FakeAiProvider respond() output invalid: ${parsed.error.message}`)
    return {
      data: parsed.data,
      model: this.model,
      tokensIn: 100,
      tokensOut: 50,
      latencyMs: 5,
      retried: false,
    }
  }
}
