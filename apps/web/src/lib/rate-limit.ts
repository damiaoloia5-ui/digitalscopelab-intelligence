/**
 * 进程内滑动窗口限流（M6 安全加固）。
 * 适用单实例/PM2 cluster 共享场景有限——生产建议叠加 Nginx limit_req
 * （见 deploy/nginx/intelligence.conf.example）；本层作为应用侧兜底。
 */
const buckets = new Map<string, number[]>()
const MAX_KEYS = 10_000

export interface RateLimitResult {
  allowed: boolean
  remaining: number
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now()
  if (buckets.size > MAX_KEYS) buckets.clear()
  const hits = (buckets.get(key) ?? []).filter((ts) => now - ts < windowMs)
  const allowed = hits.length < limit
  if (allowed) hits.push(now)
  buckets.set(key, hits)
  return { allowed, remaining: Math.max(0, limit - hits.length) }
}

export function clientKeyFromRequest(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  return (
    (forwarded ? forwarded.split(',')[0] : null)?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  )
}
