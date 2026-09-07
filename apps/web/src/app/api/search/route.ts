import { NextResponse } from 'next/server'
import { z } from 'zod'
import { searchAll } from '@/lib/data/search'
import { clientKeyFromRequest, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const QuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  page: z.coerce.number().int().min(1).default(1),
})

/** 公开搜索 API：信号全文 + 实体分组（趋势组 M3 接入）。参数经 zod 校验。 */
export async function GET(request: Request) {
  // 应用层限流兜底：30 次/分钟/IP（生产叠加 Nginx limit_req）
  const rl = rateLimit(`search:${clientKeyFromRequest(request)}`, 30, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: { code: 'RATE_LIMITED', message: 'too many search requests' } },
      { status: 429, headers: { 'Retry-After': '60' } },
    )
  }
  const url = new URL(request.url)
  const parsed = QuerySchema.safeParse({
    q: url.searchParams.get('q') ?? '',
    page: url.searchParams.get('page') ?? undefined,
  })
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: { code: 'VALIDATION_ERROR', message: 'q (1-100 chars) and page (>=1) are required' },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    )
  }
  try {
    const result = await searchAll(parsed.data.q, parsed.data.page)
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[api/search] failed:', err)
    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message: 'search temporarily unavailable' } },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
