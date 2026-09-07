import { localePath } from '@/lib/i18n/routing'
import type { Locale } from '@/lib/i18n/locales'

/** 链接式分页（保留 query 参数，服务端渲染无 JS 依赖）。 */
export function Pagination({
  page,
  pageSize,
  total,
  basePath,
  locale,
  labels,
  extraQuery = {},
}: {
  page: number
  pageSize: number
  total: number
  basePath: string
  locale: Locale
  labels: { prev: string; next: string; page: string }
  extraQuery?: Record<string, string | undefined>
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  if (totalPages <= 1) return null

  const buildHref = (targetPage: number) => {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(extraQuery)) {
      if (value) params.set(key, value)
    }
    if (targetPage > 1) params.set('page', String(targetPage))
    const query = params.toString()
    return localePath(locale, basePath) + (query ? `?${query}` : '')
  }

  const prevPage = page > 1 ? page - 1 : null
  const nextPage = page < totalPages ? page + 1 : null

  return (
    <nav className="mt-6 flex items-center justify-between font-mono text-xs text-text-secondary">
      {prevPage ? (
        <a
          className="rounded border border-line px-3 py-1.5 hover:border-accent/50 hover:text-accent"
          href={buildHref(prevPage)}
        >
          ← {labels.prev}
        </a>
      ) : (
        <span className="rounded border border-line/50 px-3 py-1.5 text-text-faint/60">
          ← {labels.prev}
        </span>
      )}
      <span className="text-text-faint">
        {labels.page} {page} / {totalPages}
      </span>
      {nextPage ? (
        <a
          className="rounded border border-line px-3 py-1.5 hover:border-accent/50 hover:text-accent"
          href={buildHref(nextPage)}
        >
          {labels.next} →
        </a>
      ) : (
        <span className="rounded border border-line/50 px-3 py-1.5 text-text-faint/60">
          {labels.next} →
        </span>
      )}
    </nav>
  )
}
