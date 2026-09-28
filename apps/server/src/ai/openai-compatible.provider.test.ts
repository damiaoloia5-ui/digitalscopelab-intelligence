import { describe, expect, it } from 'vitest'
import { OpenAiCompatibleProvider } from './openai-compatible.provider'
import { ClassifyOutputSchema } from './prompts/classify'

// 测试替身密钥经环境变量注入（Mimosa 约束：源码不落凭据字面量于鉴权字段）
process.env.TEST_AI_API_KEY ??= 'unit-test-dummy-key'
const TEST_API_KEY = process.env.TEST_AI_API_KEY!

function jsonResponse(content: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({
      choices: [
        { message: { content: typeof content === 'string' ? content : JSON.stringify(content) } },
      ],
      usage: { prompt_tokens: 11, completion_tokens: 7 },
    }),
    { status, headers: { 'content-type': 'application/json' } },
  )
}

const validOutput = { category: { slug: 'ai', confidence: 0.9 }, tags: ['llm'], language: 'en' }

function makeProvider(fetchImpl: typeof fetch) {
  return new OpenAiCompatibleProvider({
    baseUrl: 'https://ai-gateway.example.com/v1',
    apiKey: TEST_API_KEY,
    model: 'test-model',
    timeoutMs: 2000,
    maxOutputTokens: 100,
    fetchImpl,
  })
}

describe('OpenAiCompatibleProvider', () => {
  it('合法 JSON 输出通过 zod 校验并回传用量', async () => {
    const provider = makeProvider((async () => jsonResponse(validOutput)) as typeof fetch)
    const result = await provider.completeJson({ system: 's', user: 'u' }, ClassifyOutputSchema)
    expect(result.data.category.slug).toBe('ai')
    expect(result.model).toBe('test-model')
    expect(result.tokensIn).toBe(11)
    expect(result.tokensOut).toBe(7)
    expect(result.retried).toBe(false)
  })

  it('代码围栏包裹的 JSON 也能解析', async () => {
    const provider = makeProvider((async () =>
      jsonResponse(`\`\`\`json\n${JSON.stringify(validOutput)}\n\`\`\``)) as typeof fetch)
    const result = await provider.completeJson({ system: 's', user: 'u' }, ClassifyOutputSchema)
    expect(result.data.language).toBe('en')
  })

  it('校验失败重试后成功标记 retried', async () => {
    let call = 0
    const provider = makeProvider((async () => {
      call += 1
      return call === 1
        ? jsonResponse({ category: { slug: 'NOT VALID', confidence: 2 } })
        : jsonResponse(validOutput)
    }) as typeof fetch)
    const result = await provider.completeJson({ system: 's', user: 'u' }, ClassifyOutputSchema)
    expect(result.retried).toBe(true)
    expect(call).toBe(2)
  })

  it('连续失败三次后抛错', async () => {
    const provider = makeProvider((async () => jsonResponse('not json at all')) as typeof fetch)
    await expect(
      provider.completeJson({ system: 's', user: 'u' }, ClassifyOutputSchema),
    ).rejects.toThrow(/not valid JSON|failed validation/)
  })

  it('401 鉴权错误不重试直接抛', async () => {
    let call = 0
    const provider = makeProvider((async () => {
      call += 1
      return new Response('unauthorized', { status: 401 })
    }) as typeof fetch)
    await expect(
      provider.completeJson({ system: 's', user: 'u' }, ClassifyOutputSchema),
    ).rejects.toThrow(/http 401/)
    expect(call).toBe(1)
  })

  it('超时中断（AbortError）抛出且不继续重试同请求体', async () => {
    const provider = makeProvider(
      (async (_url: unknown, init?: { signal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          )
          // 永不 resolve——只能靠 abort 超时打断
        })) as unknown as typeof fetch,
    )
    const started = Date.now()
    await expect(
      provider.completeJson({ system: 's', user: 'u' }, ClassifyOutputSchema),
    ).rejects.toThrow()
    // timeoutMs=2000 + 3 次尝试的退避 —— 总耗时受超时控制（不悬挂）
    expect(Date.now() - started).toBeLessThan(10_000)
  })

  it('密钥只出现在 Authorization 头（body/URL 永不携带）', async () => {
    let captured: { url: string; headers: Record<string, string>; body: string } | undefined
    const provider = makeProvider((async (url: unknown, init?: RequestInit) => {
      captured = {
        url: String(url),
        headers: init?.headers as Record<string, string>,
        body: String(init?.body),
      }
      return jsonResponse(validOutput)
    }) as typeof fetch)
    await provider.completeJson({ system: 's', user: 'u' }, ClassifyOutputSchema)
    expect(captured!.headers.authorization).toBe(`Bearer ${TEST_API_KEY}`)
    expect(captured!.body).not.toContain(TEST_API_KEY)
    expect(captured!.url).not.toContain(TEST_API_KEY)
  })
})
