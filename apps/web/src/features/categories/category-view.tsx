import { notFound } from 'next/navigation'

import { TrendSparkline } from '@/components/trend-sparkline'
import { SignalsView } from '@/features/signals/signals-view'
import { categoryMetrics } from '@/lib/data/trends'
import { getPrisma } from '@/lib/prisma'
import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'
import { safe } from '@/lib/prisma'

/**
 * 分类页（Phase 6.6.4 I6）：真实指标 inline rail（24h / 7d / 重要度均值 /
 * 期内头条 / 趋势 sparkline）+ 既有 SignalsView 列表。不做统计卡阵列。
 */
export async function CategoryView({
  slug,
  locale,
  dict,
  page,
  sort,
}: {
  slug: string
  locale: Locale
  dict: Dictionary
  page: number
  sort: 'importance' | 'recent'
}) {
  const category = await safe(async () => {
    const prisma = getPrisma()
    return prisma.category.findUnique({
      where: { slug },
      select: { slug: true, nameZh: true, nameEn: true, descriptionZh: true, descriptionEn: true },
    })
  }, null)
  if (!category) notFound()

  const metrics = await safe(() => categoryMetrics(slug), null)
  const name = locale === 'zh-CN' ? category.nameZh : category.nameEn
  const description = locale === 'zh-CN' ? category.descriptionZh : category.descriptionEn

  return (
    <>
      <main className="mx-auto max-w-[1440px] px-6 pt-10">
        <p className="font-mono text-[13px] uppercase tracking-widest text-accent">TOPIC</p>
        {/* 页面主标题 */}
        <h1 className="mt-2 font-display text-2xl font-semibold text-text-primary">
          {name}
          <span className="ml-3 font-mono text-sm font-normal text-text-faint">/{slug}</span>
        </h1>
        {description && (
          <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-text-secondary">
            {description}
          </p>
        )}

        {/* 真实指标 inline rail（无统计卡） */}
        {metrics && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-line py-2.5 font-mono text-[13px] uppercase tracking-wider text-text-faint">
            <span>
              {dict.categoryPage.metrics24h}{' '}
              <span className="tabular-nums text-text-primary">{metrics.count24h}</span>
            </span>
            <span>
              {dict.categoryPage.metrics7d}{' '}
              <span className="tabular-nums text-text-primary">{metrics.count7d}</span>
            </span>
            {metrics.importanceMean !== null && (
              <span>
                {dict.categoryPage.importanceMean}{' '}
                <span className="tabular-nums text-text-primary">
                  {Math.round(metrics.importanceMean)}
                </span>
              </span>
            )}
            {metrics.trendDelta !== null && (
              <span className="inline-flex items-center gap-2">
                {dict.categoryPage.trendDelta}
                <TrendSparkline series={metrics.trendSeries} delta={metrics.trendDelta} />
                <span
                  className={`tabular-nums ${metrics.trendDelta > 0 ? 'text-accent' : 'text-text-faint'}`}
                >
                  {metrics.trendDelta > 0 ? '+' : ''}
                  {Math.round(metrics.trendDelta)}
                </span>
              </span>
            )}
            {metrics.topEvent && (
              <a
                href={localePath(locale, `/signals/${metrics.topEvent.id}`)}
                className="min-w-0 max-w-full truncate hover:text-accent"
              >
                {dict.categoryPage.topEvent} · {metrics.topEvent.title} →
              </a>
            )}
          </div>
        )}
      </main>
      <SignalsView
        locale={locale}
        dict={dict}
        page={page}
        sort={sort}
        categorySlug={slug}
        title={name}
        subtitle={description ?? dict.signals.subtitle}
      />
    </>
  )
}
