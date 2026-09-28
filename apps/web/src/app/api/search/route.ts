import { NextResponse } from 'next/server'
import { z } from 'zod'
import { searchAll } from '@/lib/data/search'
import { clientKeyFromRequest, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const QuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  page: z.coerce.number().int().min(1).default(1),
  // INTEL-SEARCH-FILTERS（DoD#4）：组合过滤维度，全部可选
  category: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{1,64}$/, 'category slug')
    .optional(),
  source: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{1,32}$/, 'source code')
    .optional(),
  since: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD')
    .optional(),
})

/** 公开搜索 API：信号全文 + 实体分组 + 组合过滤器（分类/来源/时间窗）。参数经 zod 校验。 */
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
    category: url.searchParams.get('category') ?? undefined,
    source: url.searchParams.get('source') ?? undefined,
    since: url.searchParams.get('since') ?? undefined,
  })
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message:
            'q (1-100 chars), page (>=1), category/source (slug), since (YYYY-MM-DD) are required',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    )
  }
  const { q, page, category, source, since } = parsed.data
  try {
    const result = await searchAll(q, page, { category, source, since })
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[api/search] failed:', err)
    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message: 'search temporarily unavailable' } },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
