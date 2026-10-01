import { EntityChip } from '@/components/badges'
import { SignalRow } from '@/components/signal-row'
import { EmptyState, SectionHeader } from '@/components/section-header'
import { Pagination } from '@/components/pagination'
import { searchAll } from '@/lib/data/search'
import type { SearchResponse } from '@/lib/data/search'
import { listCategories, listRecentSignals } from '@/lib/data/articles'
import { formatRelative } from '@/lib/format'
import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'
import { safe } from '@/lib/prisma'

/**
 * 搜索页：信号全文 + 公司/技术实体分组；趋势组为 M3 预留
 * （API/结构已分组，不渲染假 tab——诚实空态）。
 */
export async function SearchView({
  query,
  page,
  locale,
  dict,
  category,
  source,
  since,
}: {
  query: string
  page: number
  locale: Locale
  dict: Dictionary
  /** INTEL-SEARCH-FILTERS（DoD#4）：组合过滤（服务端消费，回显在结果头部） */
  category?: string
  source?: string
  since?: string
}) {
  const hasQuery = query.trim().length > 0
  const result = hasQuery
    ? await safe<SearchResponse>(() => searchAll(query, page, { category, source, since }), {
        query,
        page: 1,
        pageSize: 20,
        total: 0,
        articles: [],
        entities: [],
      })
    : null
  // I12：探索入口（真实分类 + 最新信号；空态/无查询时呈现）
  const showExplore = !hasQuery || (result !== null && result.total === 0)
  const [exploreCategories, exploreRecent] = showExplore
    ? await Promise.all([
        safe(listCategories, [] as Awaited<ReturnType<typeof listCategories>>),
        safe(() => listRecentSignals(5), [] as Awaited<ReturnType<typeof listRecentSignals>>),
      ])
    : [[], []]

  return (
    <main className="mx-auto max-w-[900px] px-6 py-10">
      <SectionHeader
        as="h1"
        kicker="SEARCH"
        title={dict.search.title}
        subtitle={dict.search.subtitle}
      />

      <form action={localePath(locale, '/search')} method="get" className="flex gap-2">
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder={dict.search.placeholder}
          aria-label={dict.search.title}
          className="flex-1 rounded border border-line bg-bg-raised px-4 py-2.5 text-sm text-text-primary placeholder:text-text-faint focus-visible:border-accent/60"
        />
        <button
          type="submit"
          className="rounded border border-accent/60 bg-accent/10 px-5 py-2.5 text-sm font-medium text-accent hover:bg-accent/20"
        >
          {dict.search.submit}
        </button>
      </form>
      <p className="mt-2 text-[13px] text-text-faint">{dict.search.hint}</p>

      {result && (
        <div className="mt-8 space-y-10">
          <section>
            <SectionHeader
              kicker="SIGNALS"
              title={`${dict.search.groupArticles} · ${dict.common.total} ${result.total} ${dict.common.items}`}
            />
            {result.articles.length > 0 ? (
              <div className="border-t border-line">
                {result.articles.map((hit) => (
                  <a
                    key={hit.id}
                    href={localePath(locale, `/signals/${hit.id}`)}
                    className="block border-b border-line px-2 py-3.5 hover:bg-bg-raised/50"
                  >
                    <p className="text-sm text-text-primary">{hit.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[13px] text-text-faint">
                      <span>
                        {hit.source.name} · {hit.source.tier}
                      </span>
                      <span>{formatRelative(hit.publishedAt, locale)}</span>
                      {hit.importanceScore !== null && (
                        <span>
                          {dict.common.importance}{' '}
                          <span className="tabular-nums text-text-primary">
                            {Math.round(hit.importanceScore)}
                          </span>
                        </span>
                      )}
                      <span className="text-accent/70">score {hit.score.toFixed(1)}</span>
                    </div>
                    {hit.summaryShort && (
                      <p className="mt-1.5 line-clamp-1 text-xs text-text-secondary">
                        {hit.summaryShort}
                      </p>
                    )}
                  </a>
                ))}
              </div>
            ) : (
              <EmptyState title={dict.search.empty} />
            )}
            {result.total > result.pageSize && (
              <Pagination
                page={result.page}
                pageSize={result.pageSize}
                total={result.total}
                basePath="/search"
                locale={locale}
                labels={{ prev: dict.common.prev, next: dict.common.next, page: dict.common.page }}
                extraQuery={{ q: query }}
              />
            )}
          </section>

          <section>
            <SectionHeader kicker="ENTITIES" title={dict.search.groupEntities} />
            {result.entities.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {result.entities.map((entity) => (
                  <EntityChip key={entity.id} name={entity.name} type={entity.type} />
                ))}
              </div>
            ) : (
              <EmptyState title={dict.search.entitiesEmpty} />
            )}
          </section>

          <p className="font-mono text-[13px] text-text-faint">{dict.search.groupTrendsPending}</p>
        </div>
      )}

      {/* I12：真实探索入口（无查询或零结果时） */}
      {showExplore && (
        <section className="mt-10 border-t border-line pt-4">
          <p className="font-mono text-[13px] text-text-faint">{dict.search.emptyExplore}</p>
          <div className="mt-3 grid grid-cols-1 gap-8 md:grid-cols-2">
            <div>
              <p className="font-mono text-[13px] uppercase tracking-widest text-text-faint">
                {dict.search.trendingCategories}
              </p>
              <ul className="mt-2 space-y-1.5">
                {exploreCategories.slice(0, 6).map((category) => (
                  <li key={category.slug} className="flex items-baseline gap-2 text-sm">
                    <a
                      href={localePath(locale, `/categories/${category.slug}`)}
                      className="text-text-secondary hover:text-accent"
                    >
                      {locale === 'zh-CN' ? category.nameZh : category.nameEn}
                    </a>
                    <span className="font-mono text-[13px] text-text-faint">→</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="font-mono text-[13px] uppercase tracking-widest text-text-faint">
                {dict.search.recentSignals}
              </p>
              <div className="mt-1 border-t border-line">
                {exploreRecent.map((item) => (
                  <SignalRow key={item.id} item={item} locale={locale} dict={dict} />
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
    </main>
  )
}
