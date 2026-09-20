// @vitest-environment node
import { createHmac } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { POST } from './route'

/**
 * Phase 6.8 P1-3 契约测试：current ✓ / next ✓ / expired ✗ / future ✗ /
 * tampered ✗ / replay ✗ / wrong-unit(ms) ✗ / unconfigured 501。
 * 注：revalidatePath 在 node 环境不可用——仅校验鉴权层（401/501 先于缓存调用），
 * 成功路径以 401/501 之外的任何结果（或缓存层抛错）作为「通过鉴权」的证据，
 * 这里对成功路径 mock next/cache。
 */
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const CURRENT = 'intel-revalidate-secret-current'
const NEXT = 'intel-revalidate-secret-next'

function sign(secret: string, ts: number, rawBody: string): string {
  return createHmac('sha256', secret).update(`${ts}:${rawBody}`).digest('hex')
}

function makeRequest(ts: string, sig: string, body: string): Request {
  return new Request('http://localhost/api/revalidate', {
    method: 'POST',
    headers: { 'x-dsl-timestamp': ts, 'x-dsl-signature': sig, 'content-type': 'application/json' },
    body,
  })
}

let unique = 0
/** 防重放是进程内状态：每例用唯一 body 避免跨用例串扰 */
function freshBody(): string {
  unique += 1
  return JSON.stringify({ type: 'brief', date: '2026-09-08', n: unique })
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('POST /api/revalidate 契约（P1-3 统一协议）', () => {
  it('未配置 → 501', async () => {
    vi.stubEnv('INTELLIGENCE_REVALIDATE_SECRET', '')
    const res = await POST(makeRequest('1', 'x', '{}'))
    expect(res.status).toBe(501)
  })

  it('CURRENT secret（秒）→ 通过鉴权（200）', async () => {
    vi.stubEnv('INTELLIGENCE_REVALIDATE_SECRET', CURRENT)
    vi.stubEnv('INTELLIGENCE_REVALIDATE_SECRET_NEXT', '')
    const ts = Math.floor(Date.now() / 1000)
    const body = freshBody()
    const res = await POST(makeRequest(String(ts), sign(CURRENT, ts, body), body))
    expect(res.status).toBe(200)
    expect((await res.json()).ok).toBe(true)
  })

  it('NEXT secret（轮换重叠期）→ 200；第三方旧 secret → 401', async () => {
    vi.stubEnv('INTELLIGENCE_REVALIDATE_SECRET', CURRENT)
    vi.stubEnv('INTELLIGENCE_REVALIDATE_SECRET_NEXT', NEXT)
    const ts = Math.floor(Date.now() / 1000)
    const bodyNext = freshBody()
    const resNext = await POST(makeRequest(String(ts), sign(NEXT, ts, bodyNext), bodyNext))
    expect(resNext.status).toBe(200)
    const bodyOld = freshBody()
    const resOld = await POST(makeRequest(String(ts), sign('retired-secret', ts, bodyOld), bodyOld))
    expect(resOld.status).toBe(401)
  })

  it('过期时间戳（-301s）→ 401', async () => {
    vi.stubEnv('INTELLIGENCE_REVALIDATE_SECRET', CURRENT)
    const ts = Math.floor(Date.now() / 1000) - 301
    const body = freshBody()
    const res = await POST(makeRequest(String(ts), sign(CURRENT, ts, body), body))
    expect(res.status).toBe(401)
  })

  it('未来时间戳（+301s）→ 401', async () => {
    vi.stubEnv('INTELLIGENCE_REVALIDATE_SECRET', CURRENT)
    const ts = Math.floor(Date.now() / 1000) + 301
    const body = freshBody()
    const res = await POST(makeRequest(String(ts), sign(CURRENT, ts, body), body))
    expect(res.status).toBe(401)
  })

  it('篡改 body → 401', async () => {
    vi.stubEnv('INTELLIGENCE_REVALIDATE_SECRET', CURRENT)
    const ts = Math.floor(Date.now() / 1000)
    const signed = freshBody()
    const res = await POST(makeRequest(String(ts), sign(CURRENT, ts, signed), freshBody() + ' '))
    expect(res.status).toBe(401)
  })

  it('重放（同 ts+签名第二次）→ 401', async () => {
    vi.stubEnv('INTELLIGENCE_REVALIDATE_SECRET', CURRENT)
    const ts = Math.floor(Date.now() / 1000)
    const body = freshBody()
    const headers = { ts: String(ts), sig: sign(CURRENT, ts, body) }
    const first = await POST(makeRequest(headers.ts, headers.sig, body))
    expect(first.status).toBe(200)
    const replay = await POST(makeRequest(headers.ts, headers.sig, body))
    expect(replay.status).toBe(401)
  })

  it('wrong-unit：毫秒时间戳（签名按 ms 值）→ 401', async () => {
    vi.stubEnv('INTELLIGENCE_REVALIDATE_SECRET', CURRENT)
    const tsMs = Date.now() // 毫秒值
    const body = freshBody()
    const res = await POST(makeRequest(String(tsMs), sign(CURRENT, tsMs, body), body))
    expect(res.status).toBe(401)
  })
})
