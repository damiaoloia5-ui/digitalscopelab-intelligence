import { createHmac, timingSafeEqual } from 'node:crypto'

/** 发布链签名校验（与 server src/lib/webhook.ts 同一算法，跨仓不共享代码）。 */
export function verifySignature(
  secret: string,
  timestamp: number,
  rawBody: string,
  signature: string,
): boolean {
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() - timestamp) > 5 * 60_000) return false
  const expected = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(signature, 'utf8')
  return a.length === b.length && timingSafeEqual(a, b)
}
