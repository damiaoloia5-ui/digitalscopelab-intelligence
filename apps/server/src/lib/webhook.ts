import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * 发布链 HMAC（Phase 6.8 P1-3 统一协议，与生态 Blog /api/rebuild、api 仓
 * lib/webhook.ts 同一约定）：
 *   - header：x-dsl-timestamp / x-dsl-signature
 *   - timestamp 单位：**Unix seconds**（毫秒值视为错误单位直接拒绝）
 *   - canonical body：`${timestamp}:${rawBody}`（冒号分隔，生态统一）
 *   - algorithm：HMAC-SHA256 → hex
 *   - 允许偏差：±300 秒（接收端校验）
 *   - 轮换：发送端只用 CURRENT（INTELLIGENCE_REVALIDATE_SECRET）；
 *     接收端同时接受 CURRENT / NEXT（_NEXT，重叠期双读）。
 */
export const REVALIDATE_PROTOCOL = {
  timestampHeader: 'x-dsl-timestamp',
  signatureHeader: 'x-dsl-signature',
  unit: 'unix-seconds' as const,
  skewSeconds: 300,
} as const

export function signPayload(secret: string, timestampSeconds: number, rawBody: string): string {
  return createHmac('sha256', secret).update(`${timestampSeconds}:${rawBody}`).digest('hex')
}

export function verifySignature(
  secret: string,
  timestampSeconds: number,
  rawBody: string,
  signature: string,
): boolean {
  if (!Number.isFinite(timestampSeconds)) return false
  // 单位防护：毫秒时间戳（>1e12）在 ±300s 窗口外本就必败，这里显式拒绝并归类 wrong-unit
  if (timestampSeconds > 1e12) return false
  if (Math.abs(Math.floor(Date.now() / 1000) - timestampSeconds) > REVALIDATE_PROTOCOL.skewSeconds)
    return false
  const expected = signPayload(secret, timestampSeconds, rawBody)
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
    const timestampSeconds = Math.floor(Date.now() / 1000)
    const res = await fetchImpl(`${webPublicUrl.replace(/\/+$/, '')}/api/revalidate`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [REVALIDATE_PROTOCOL.timestampHeader]: String(timestampSeconds),
        [REVALIDATE_PROTOCOL.signatureHeader]: signPayload(secret, timestampSeconds, rawBody),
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
