import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * 发布链 HMAC 签名（对齐 Blog /api/rebuild Phase 8F 模式）：
 * x-signature = HMAC_SHA256(secret, `${timestamp}.${rawBody}`)
 */
export function signPayload(secret: string, timestamp: number, rawBody: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')
}

export function verifySignature(
  secret: string,
  timestamp: number,
  rawBody: string,
  signature: string,
): boolean {
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() - timestamp) > 5 * 60_000) return false
  const expected = signPayload(secret, timestamp, rawBody)
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(signature, 'utf8')
  return a.length === b.length && timingSafeEqual(a, b)
}

/** 向 web /api/revalidate 发签名通知（失败只记日志，不影响发布状态）。 */
export async function notifyRevalidate(
  webPublicUrl: string,
  secret: string,
  payload: object,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const rawBody = JSON.stringify(payload)
    const timestamp = Date.now()
    const res = await fetchImpl(`${webPublicUrl.replace(/\/+$/, '')}/api/revalidate`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-timestamp': String(timestamp),
        'x-signature': signPayload(secret, timestamp, rawBody),
      },
      body: rawBody,
      signal: AbortSignal.timeout(10_000),
    })
    return res.ok
  } catch (err) {
    console.warn('[webhook] revalidate notify failed:', err instanceof Error ? err.message : err)
    return false
  }
}
