import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { verifySignature } from '@/lib/revalidate'

export const dynamic = 'force-dynamic'

/**
 * 发布链入口（server HMAC 通知 → web ISR 失效，对齐 Blog /api/rebuild 模式）。
 * 校验：x-timestamp ±5min + x-signature = HMAC_SHA256(secret, `${ts}.${rawBody}`)。
 */
export async function POST(request: Request): Promise<Response> {
  const secret = process.env.INTELLIGENCE_REVALIDATE_SECRET
  if (!secret) {
    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message: 'revalidate not configured' } },
      { status: 500 },
    )
  }
  const timestamp = Number.parseInt(request.headers.get('x-timestamp') ?? '', 10)
  const signature = request.headers.get('x-signature') ?? ''
  const rawBody = await request.text()

  if (!verifySignature(secret, timestamp, rawBody, signature)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'invalid signature' } },
      { status: 401 },
    )
  }

  let payload: { type?: string; date?: string }
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'invalid json' } },
      { status: 400 },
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

  return NextResponse.json({ ok: true })
}
