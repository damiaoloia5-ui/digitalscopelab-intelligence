import { notFound } from 'next/navigation'

import { SourceBadge } from '@/components/badges'
import { SignalRow } from '@/components/signal-row'
import { getSourceContext, listRecentSignals } from '@/lib/data/articles'
import { formatRelative } from '@/lib/format'
import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'
import { safe } from '@/lib/prisma'

/**
 * 来源上下文页（Phase 6.6.4 I5）：真实 Source 字段（tier / homeUrl / language）
 * + 已发布计数 + 分类分布 + 该来源近期信号。不做信誉假数据。
 */
export async function SourceView({
  code,
  locale,
  dict,
}: {
  code: string
  locale: Locale
  dict: Dictionary
}) {
  const source = await safe(() => getSourceContext(code), null)
  if (!source) notFound()

  const recent = await safe(
    async () =>
      (await listRecentSignals(60)).filter((item) => item.source.code === code).slice(0, 8),
    [] as Awaited<ReturnType<typeof listRecentSignals>>,
  )

  return (
    <main className="mx-auto max-w-[900px] px-6 py-10">
      <nav
        aria-label="breadcrumb"
        className="flex items-center gap-2 font-mono text-[13px] text-text-faint"
      >
        <a href={localePath(locale, '/')} className="hover:text-accent">
          {dict.breadcrumb.home}
        </a>
        <span aria-hidden>/</span>
        <span>{dict.sources.title}</span>
      </nav>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <SourceBadge
          name={source.name}
          tier={source.tier}
          tierLabel={dict.signals.tierShort[source.tier as keyof typeof dict.signals.tierShort]}
        />
        <span className="font-mono text-[13px] uppercase text-text-faint">
          {source.code} · LANG {source.language.toUpperCase()}
        </span>
      </div>
      {/* 页面主标题 */}
      <h1 className="mt-3 font-display text-2xl font-semibold text-text-primary">{source.name}</h1>
      <p className="mt-1 text-sm text-text-secondary">{dict.sources.subtitle}</p>

      {/* 真实指标 inline rail */}
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-line py-2.5 font-mono text-[13px] uppercase tracking-wider text-text-faint">
        <span>
          {dict.sources.articlesCollected}{' '}
          <span className="tabular-nums text-text-primary">{source.publishedCount}</span>
        </span>
        {source.latest && (
          <a
            href={localePath(locale, `/signals/${source.latest.id}`)}
            className="min-w-0 max-w-full truncate hover:text-accent"
          >
            {dict.sources.latestArticle} · {formatRelative(source.latest.publishedAt, locale)} →
          </a>
        )}
        <a
          href={source.homeUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="hover:text-accent"
        >
          {dict.sources.homepage}
        </a>
      </div>

      {source.categories.length > 0 && (
        <section className="mt-8">
          <p className="font-mono text-[13px] uppercase tracking-widest text-text-faint">
            {dict.sources.categoriesCovered}
          </p>
          <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1.5 font-mono text-[13px]">
            {source.categories.map((category) => (
              <li key={category.slug} className="flex items-baseline gap-2">
                <a
                  href={localePath(locale, `/categories/${category.slug}`)}
                  className="text-text-secondary hover:text-accent"
                >
                  {locale === 'zh-CN' ? category.nameZh : category.nameEn}
                </a>
                <span className="tabular-nums text-text-faint">{category.count}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {recent.length > 0 && (
        <section className="mt-8">
          <p className="font-mono text-[13px] uppercase tracking-widest text-text-faint">
            {dict.sources.recentFromSource}
          </p>
          <div className="mt-2 border-t border-line">
            {recent.map((item) => (
              <SignalRow key={item.id} item={item} locale={locale} dict={dict} />
            ))}
          </div>
        </section>
      )}
    </main>
  )
}
