import { describe, expect, it } from 'vitest'
import { FetchGuardError, safeFetchText } from './fetch-guard'

const OK_OPTIONS = { timeoutMs: 2000, maxBytes: 1000, userAgent: 'test-agent' }
const PUBLIC_DEPS = {
  resolveHost: async () => ['93.184.216.34'],
  fetchImpl: (async () => new Response('<rss>ok</rss>', { status: 200 })) as typeof fetch,
}

function expectCode(p: Promise<unknown>, code: string): Promise<void> {
  return expect(p).rejects.toMatchObject({ code })
}

describe('safeFetchText（SSRF 守卫）', () => {
  it('拒绝非 http/https 协议', async () => {
    await expectCode(safeFetchText('file:///etc/passwd', OK_OPTIONS, PUBLIC_DEPS), 'BAD_PROTOCOL')
    await expectCode(
      safeFetchText('ftp://example.com/feed', OK_OPTIONS, PUBLIC_DEPS),
      'BAD_PROTOCOL',
    )
  })

  it('拒绝非 80/443 端口', async () => {
    await expectCode(
      safeFetchText('https://example.com:8080/feed', OK_OPTIONS, PUBLIC_DEPS),
      'BAD_PORT',
    )
  })

  it('拒绝环回 / 私有 / 保留地址（IP 字面量）', async () => {
    await expectCode(
      safeFetchText('http://127.0.0.1/feed', OK_OPTIONS, PUBLIC_DEPS),
      'PRIVATE_ADDRESS',
    )
    await expectCode(
      safeFetchText('http://10.1.2.3/feed', OK_OPTIONS, PUBLIC_DEPS),
      'PRIVATE_ADDRESS',
    )
    await expectCode(
      safeFetchText('http://192.168.1.1/feed', OK_OPTIONS, PUBLIC_DEPS),
      'PRIVATE_ADDRESS',
    )
    await expectCode(safeFetchText('http://[::1]/feed', OK_OPTIONS, PUBLIC_DEPS), 'PRIVATE_ADDRESS')
  })

  it('拒绝内网域名后缀与解析到私网的主机', async () => {
    await expectCode(safeFetchText('http://db.internal/feed', OK_OPTIONS, PUBLIC_DEPS), 'BAD_HOST')
    await expectCode(safeFetchText('http://localhost/feed', OK_OPTIONS, PUBLIC_DEPS), 'BAD_HOST')
    await expectCode(
      safeFetchText('https://evil.example.com/feed', OK_OPTIONS, {
        ...PUBLIC_DEPS,
        resolveHost: async () => ['169.254.169.254'],
      }),
      'PRIVATE_ADDRESS',
    )
  })

  it('重定向跳私网被拦截（手动跟随逐跳校验）', async () => {
    await expectCode(
      safeFetchText('https://good.example.com/feed', OK_OPTIONS, {
        ...PUBLIC_DEPS,
        fetchImpl: (async () =>
          new Response(null, {
            status: 302,
            headers: { location: 'http://169.254.169.254/latest/meta-data' },
          })) as typeof fetch,
      }),
      'PRIVATE_ADDRESS',
    )
  })

  it('响应体超过上限被截断报错', async () => {
    await expectCode(
      safeFetchText(
        'https://example.com/feed',
        { ...OK_OPTIONS, maxBytes: 10 },
        {
          ...PUBLIC_DEPS,
          fetchImpl: (async () => new Response('x'.repeat(100), { status: 200 })) as typeof fetch,
        },
      ),
      'BODY_TOO_LARGE',
    )
  })

  it('合法公网请求返回正文', async () => {
    const body = await safeFetchText('https://example.com/feed', OK_OPTIONS, PUBLIC_DEPS)
    expect(body).toBe('<rss>ok</rss>')
  })

  it('HTTP 错误状态抛 HTTP_ERROR', async () => {
    await expectCode(
      safeFetchText('https://example.com/feed', OK_OPTIONS, {
        ...PUBLIC_DEPS,
        fetchImpl: (async () => new Response('nope', { status: 404 })) as typeof fetch,
      }),
      'HTTP_ERROR',
    )
  })
})

describe('FetchGuardError 形状', () => {
  it('携带 code 便于任务统计归因', () => {
    const err = new FetchGuardError('x', 'BAD_HOST')
    expect(err.name).toBe('FetchGuardError')
  })
})
