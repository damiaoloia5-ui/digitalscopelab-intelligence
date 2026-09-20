import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * 发布链签名校验（与 server src/lib/webhook.ts 同一协议，跨仓不共享代码）。
 * Phase 6.8 P1-3 统一：x-dsl-timestamp（Unix seconds）/ x-dsl-signature =
 * HMAC_SHA256(secret, `${timestamp}:${rawBody}`)；±300s；毫秒单位显式拒绝；
 * CURRENT / NEXT 双值轮换（任一通过即可）。
 */
export const REVALIDATE_PROTOCOL = {
  timestampHeader: 'x-dsl-timestamp',
  signatureHeader: 'x-dsl-signature',
  unit: 'unix-seconds' as const,
  skewSeconds: 300,
} as const

function matchesSecret(
  secret: string,
  timestampSeconds: number,
  rawBody: string,
  signature: string,
): boolean {
  const expected = createHmac('sha256', secret)
    .update(`${timestampSeconds}:${rawBody}`)
    .digest('hex')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(signature, 'utf8')
  return a.length === b.length && timingSafeEqual(a, b)
}

export function verifySignature(
  secrets: string[],
  timestampSeconds: number,
  rawBody: string,
  signature: string,
): boolean {
  if (!Number.isFinite(timestampSeconds)) return false
  // 单位防护：毫秒时间戳（>1e12）直接拒绝（wrong-unit）
  if (timestampSeconds > 1e12) return false
  if (Math.abs(Math.floor(Date.now() / 1000) - timestampSeconds) > REVALIDATE_PROTOCOL.skewSeconds)
    return false
  return secrets.some(
    (secret) => secret.length > 0 && matchesSecret(secret, timestampSeconds, rawBody, signature),
  )
}
