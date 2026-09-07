import { NextResponse } from 'next/server'
import { z } from 'zod'
import { relatedIntelligence } from '@/lib/data/ecosystem'

export const revalidate = 300

const QuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  limit: z.coerce.number().int().min(1).max(10).default(5),
})

/** Blog 关联契约端点（公开，可缓存；详见 docs/ECOSYSTEM_INTEGRATION.md）。 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const parsed = QuerySchema.safeParse({
    q: url.searchParams.get('q') ?? '',
    limit: url.searchParams.get('limit') ?? undefined,
  })
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'q (1-100) and limit (1-10) required' } },
      { status: 400 },
    )
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? url.origin
  const result = await relatedIntelligence(parsed.data.q, siteUrl, parsed.data.limit).catch(() => ({
    query: parsed.data.q,
    signals: [],
    entities: [],
  }))
  return NextResponse.json(result, { headers: { 'Cache-Control': 'public, max-age=300' } })
}
