import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { verifySignature, REVALIDATE_PROTOCOL } from '@/lib/revalidate'

export const dynamic = 'force-dynamic'

/**
 * 发布链入口（server HMAC 通知 → web ISR 失效）。
 * 协议（Phase 6.8 P1-3）：x-dsl-timestamp（Unix seconds）±300s，
 * x-dsl-signature = HMAC_SHA256(secret, `${timestamp}:${rawBody}`)；
 * CURRENT（INTELLIGENCE_REVALIDATE_SECRET）/ NEXT（..._SECRET_NEXT）双值；
 * 同签名时间窗内防重放；未配置 → 501（不开放无签名失效）。
 */
const seenSignatures = new Map<string, number>()

function pruneSeen(): void {
  const now = Date.now()
  for (const [key, expiresAt] of seenSignatures) {
    if (expiresAt <= now) seenSignatures.delete(key)
  }
}

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.INTELLIGENCE_REVALIDATE_SECRET
  const secretNext = process.env.INTELLIGENCE_REVALIDATE_SECRET_NEXT
  if (secret === undefined || secret.length === 0) {
    return NextResponse.json(
      { error: { code: 'NOT_CONFIGURED', message: 'revalidate not configured' } },
      { status: 501, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  const timestamp = Number.parseInt(
    request.headers.get(REVALIDATE_PROTOCOL.timestampHeader) ?? '',
    10,
  )
  const signature = request.headers.get(REVALIDATE_PROTOCOL.signatureHeader) ?? ''
  const rawBody = await request.text()

  pruneSeen()
  const replayKey = `${timestamp}:${signature}`
  const signatureOk = verifySignature([secret, secretNext ?? ''], timestamp, rawBody, signature)
  if (!signatureOk || seenSignatures.has(replayKey)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'invalid signature or replayed request' } },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    )
  }
  seenSignatures.set(replayKey, Date.now() + REVALIDATE_PROTOCOL.skewSeconds * 1000)

  let payload: { type?: string; date?: string }
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'invalid json' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  if (payload.type === 'brief' && payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)) {
    for (const locale of ['', '/en']) {
      revalidatePath(`${locale}/`)
      revalidatePath(`${locale}/brief`)
      revalidatePath(`${locale}/brief/${payload.date}`)
    }
  } else {
    for (const locale of ['', '/en']) revalidatePath(`${locale}/`)
  }

  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
}
