import { EmptyState, SectionHeader } from '@/components/section-header'
import { Pagination } from '@/components/pagination'
import { SignalRow } from '@/components/signal-row'
import { TagChip } from '@/components/badges'
import { hotTags, listCategories, listPublishedSignals, type SortKey } from '@/lib/data/articles'
import type { ListResult } from '@/lib/data/articles'
import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'
import { safe } from '@/lib/prisma'

interface SignalsViewProps {
  locale: Locale
  dict: Dictionary
  page: number
  sort: SortKey
  /** 命中的分类 slug（分类页复用）；tagSlug 同理（标签页复用） */
  categorySlug?: string
  tagSlug?: string
  title?: string
  subtitle?: string
}

/** Signal Feed（分类页 / 标签页复用同一视图：预过滤 + 定制标题）。 */
export async function SignalsView({
  locale,
  dict,
  page,
  sort,
  categorySlug,
  tagSlug,
  title,
  subtitle,
}: SignalsViewProps) {
  const [categories, tags] = await Promise.all([
    safe(listCategories, [] as Awaited<ReturnType<typeof listCategories>>),
    safe(() => hotTags(12), [] as Awaited<ReturnType<typeof hotTags>>),
  ])
  const category = categorySlug ? categories.find((c) => c.slug === categorySlug) : undefined
  const categoryId = category?.id

  // tagSlug → tagId（经热标签或全量查询；这里直接按 slug 查列表服务）
  let tagId: number | undefined
  if (tagSlug) {
    const { getPrisma } = await import('@/lib/prisma')
    tagId = await safe(async () => {
      const tag = await getPrisma().tag.findUnique({
        where: { slug: tagSlug },
        select: { id: true },
      })
      return tag?.id
    }, undefined)
  }

  const fallback: ListResult = { items: [], total: 0, page: 1, pageSize: 20 }
  const result = await safe<ListResult>(
    () => listPublishedSignals({ page, sort, categoryId, tagId }),
    fallback,
  )

  // 分类页 / 标签页复用时解析标题与导语
  const localCategoryName = category
    ? locale === 'zh-CN'
      ? category.nameZh
      : category.nameEn
    : undefined
  const resolvedTitle =
    title ??
    (localCategoryName
      ? `${dict.taxonomy.categoryTitle} · ${localCategoryName}`
      : tagSlug
        ? `${dict.taxonomy.tagTitle} · #${tagSlug}`
        : dict.signals.title)
  const resolvedSubtitle =
    subtitle ?? (localCategoryName || tagSlug ? dict.taxonomy.categoryIntro : dict.signals.subtitle)

  const buildHref = (overrides: { category?: string; sort?: SortKey }) => {
    const params = new URLSearchParams()
    const nextCategory = overrides.category ?? categorySlug
    const nextSort = overrides.sort ?? sort
    if (nextCategory) params.set('category', nextCategory)
    if (nextSort === 'recent') params.set('sort', 'recent')
    if (page > 1) params.set('page', String(page))
    const query = params.toString()
    return localePath(locale, '/signals') + (query ? `?${query}` : '')
  }

  return (
    <main className="mx-auto max-w-[1440px] px-6 py-8">
      <SectionHeader
        as="h1"
        kicker="SIGNAL FEED"
        title={resolvedTitle}
        subtitle={resolvedSubtitle}
      />

      {/* 筛选条：分类链接 + 排序切换（链接式，服务端渲染） */}
      <div className="mb-4 flex flex-wrap items-center gap-2 border-y border-line py-3 text-xs">
        <span className="font-mono text-[13px] uppercase tracking-wider text-text-faint">
          {dict.signals.filterCategory}
        </span>
        <a
          href={buildHref({ category: undefined })}
          className={`rounded-sm px-2 py-1 ${!categorySlug ? 'bg-accent/15 text-accent' : 'text-text-secondary hover:text-text-primary'}`}
        >
          {dict.signals.filterAll}
        </a>
        {categories.map((c) => (
          <a
            key={c.slug}
            href={buildHref({ category: c.slug })}
            className={`rounded-sm px-2 py-1 ${categorySlug === c.slug ? 'bg-accent/15 text-accent' : 'text-text-secondary hover:text-text-primary'}`}
          >
            {locale === 'zh-CN' ? c.nameZh : c.nameEn}
          </a>
        ))}
        <span className="ml-auto flex items-center gap-1 font-mono text-[13px]">
          <a
            href={buildHref({ sort: 'importance' })}
            className={`rounded px-2 py-1 ${sort !== 'recent' ? 'text-accent' : 'text-text-faint hover:text-text-secondary'}`}
          >
            {dict.signals.sortImportance}
          </a>
          <span className="text-line">/</span>
          <a
            href={buildHref({ sort: 'recent' })}
            className={`rounded px-2 py-1 ${sort === 'recent' ? 'text-accent' : 'text-text-faint hover:text-text-secondary'}`}
          >
            {dict.signals.sortRecent}
          </a>
        </span>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-8 lg:grid-cols-[2.5fr_1fr]">
        <div>
          {result.items.length > 0 ? (
            <>
              <p className="mb-2 font-mono text-[13px] text-text-faint">
                {dict.common.total} {result.total} {dict.common.items}
              </p>
              <div className="border-t border-line">
                {result.items.map((item) => (
                  <SignalRow key={item.id} item={item} locale={locale} dict={dict} />
                ))}
              </div>
              <Pagination
                page={result.page}
                pageSize={result.pageSize}
                total={result.total}
                basePath="/signals"
                locale={locale}
                labels={{ prev: dict.common.prev, next: dict.common.next, page: dict.common.page }}
                extraQuery={{
                  category: categorySlug,
                  sort: sort === 'recent' ? 'recent' : undefined,
                }}
              />
            </>
          ) : (
            <EmptyState
              title={dict.signals.empty}
              body={dict.ticker.empty}
              action={
                <a className="text-accent hover:underline" href={localePath(locale, '/signals')}>
                  {dict.common.viewAll}
                </a>
              }
            />
          )}
        </div>

        <aside className="space-y-6">
          {tags.length > 0 && (
            <section className="rounded border border-line bg-bg-raised p-5">
              <p className="font-mono text-[13px] uppercase tracking-widest text-text-faint">
                {dict.signals.hotTags}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <TagChip
                    key={tag.slug}
                    slug={tag.slug}
                    href={localePath(locale, `/tags/${tag.slug}`)}
                  />
                ))}
              </div>
            </section>
          )}
          <section className="rounded border border-line bg-bg-raised p-5">
            <p className="text-xs leading-relaxed text-text-faint">{dict.signals.tierNote}</p>
          </section>
        </aside>
      </div>
    </main>
  )
}
