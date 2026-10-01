import { notFound } from 'next/navigation'
import { EmptyState, SectionHeader } from '@/components/section-header'
import { formatCount, formatRelative } from '@/lib/format'
import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'
import { listGraphEdges, listRadarEntities, getRadarDetail, type RadarType } from '@/lib/data/radar'
import type { GraphEdge, RadarDetail, RadarListItem } from '@/lib/data/radar'
import { safe } from '@/lib/prisma'

/** /companies 与 /technologies 列表（Company / Technology Radar）。 */
export async function RadarListView({
  type,
  locale,
  dict,
}: {
  type: RadarType
  locale: Locale
  dict: Dictionary
}) {
  const isCompany = type === 'COMPANY'
  const items = await safe<RadarListItem[]>(() => listRadarEntities(type), [])
  const basePath = isCompany ? '/companies' : '/technologies'

  return (
    <main className="mx-auto max-w-[1000px] px-6 py-10">
      <SectionHeader
        as="h1"
        kicker={isCompany ? 'COMPANY RADAR' : 'TECHNOLOGY RADAR'}
        title={isCompany ? dict.radar.companiesTitle : dict.radar.technologiesTitle}
        subtitle={isCompany ? dict.radar.companiesSubtitle : dict.radar.technologiesSubtitle}
      />
      {items.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((item) => (
            <a
              key={item.id}
              href={localePath(locale, `${basePath}/${item.normalizedName}`)}
              className="rounded border border-line bg-bg-raised p-4 transition-colors hover:border-accent/40"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-semibold text-text-primary">
                  {item.name}
                </span>
                <span className="font-mono text-xs tabular-nums text-text-faint">
                  {formatCount(item.articleCount, locale)} {dict.daily.metricsArticles}
                </span>
              </div>
              {item.description && (
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-text-secondary">
                  {item.description}
                </p>
              )}
            </a>
          ))}
        </div>
      ) : (
        <EmptyState title={dict.radar.empty} body={dict.dashboard.entitiesPending} />
      )}
    </main>
  )
}

/** /companies/[slug] 与 /technologies/[slug]：简介 / 最新事件 / 时间线 / 关系。 */
export async function RadarDetailView({
  type,
  slug,
  locale,
  dict,
}: {
  type: RadarType
  slug: string
  locale: Locale
  dict: Dictionary
}) {
  if (!/^[a-z0-9#._ -]{2,120}$/i.test(slug)) notFound()
  const detail = await safe<RadarDetail | null>(() => getRadarDetail(type, slug), null)
  if (!detail) notFound()
  const basePath = type === 'COMPANY' ? '/companies' : '/technologies'

  return (
    <main className="mx-auto max-w-[860px] px-6 py-10">
      <p className="font-mono text-[13px] uppercase tracking-widest text-text-faint">
        {type === 'COMPANY' ? 'COMPANY RADAR' : 'TECHNOLOGY RADAR'}
      </p>
      <div className="mt-2 flex items-baseline justify-between gap-4">
        <h1 className="font-display text-2xl font-semibold text-text-primary">{detail.name}</h1>
        <span className="font-mono text-xs text-text-faint">
          {formatCount(detail.articleCount, locale)} {dict.daily.metricsArticles}
        </span>
      </div>
      {detail.description && (
        <p className="mt-3 text-sm leading-7 text-text-secondary">{detail.description}</p>
      )}

      <section className="mt-8">
        <SectionHeader kicker="TIMELINE" title={dict.radar.timeline} />
        {detail.timeline.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {[...detail.timeline].reverse().map((entry) => (
              <span
                key={entry.month}
                className="rounded border border-line bg-bg-raised px-3 py-1.5 font-mono text-xs text-text-secondary"
              >
                {entry.month} <span className="text-accent">{entry.count}</span>
              </span>
            ))}
          </div>
        ) : (
          <EmptyState title={dict.radar.noSignals} />
        )}
      </section>

      <section className="mt-8">
        <SectionHeader kicker="RELATIONS" title={dict.radar.relatedEntities} />
        {detail.relations.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {detail.relations.map((relation, index) => (
              <a
                key={`${relation.normalizedName}-${index}`}
                href={localePath(locale, `/graph`)}
                className="inline-flex items-center gap-1.5 rounded border border-line px-2 py-1 text-xs text-text-secondary hover:border-accent/40 hover:text-accent"
              >
                <span className="font-mono text-[12.5px] text-signal-neutral">
                  {relation.direction === 'out' ? '→' : '←'}
                </span>
                {relation.name}
                <span className="font-mono text-[12.5px] text-text-faint">
                  {dict.radar.kinds[relation.kind]}
                </span>
              </a>
            ))}
          </div>
        ) : (
          <EmptyState title={dict.radar.noRelations} />
        )}
      </section>

      <section className="mt-8">
        <SectionHeader kicker="SIGNALS" title={dict.radar.relatedArticles} />
        {detail.recentArticles.length > 0 ? (
          <div className="border-t border-line">
            {detail.recentArticles.map((article) => (
              <a
                key={article.id}
                href={localePath(locale, `/signals/${article.id}`)}
                className="flex items-center gap-4 border-b border-line px-2 py-3 hover:bg-bg-raised/50"
              >
                <time className="w-20 shrink-0 font-mono text-[13px] text-text-faint">
                  {formatRelative(article.publishedAt, locale)}
                </time>
                <span className="truncate text-sm text-text-primary">{article.title}</span>
              </a>
            ))}
          </div>
        ) : (
          <EmptyState title={dict.radar.noSignals} />
        )}
      </section>
    </main>
  )
}

/** /graph：知识图谱边表（基础关系视图，Trend Map 可视化为 Phase 2）。 */
export async function GraphView({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const edges = await safe<GraphEdge[]>(() => listGraphEdges(100), [])
  return (
    <main className="mx-auto max-w-[860px] px-6 py-10">
      <SectionHeader
        as="h1"
        kicker="KNOWLEDGE GRAPH"
        title={dict.radar.graphTitle}
        subtitle={dict.radar.graphSubtitle}
      />
      {edges.length > 0 ? (
        <div className="border-t border-line font-mono text-xs">
          {edges.map((edge, index) => (
            <div key={index} className="flex items-center gap-3 border-b border-line px-2 py-2.5">
              <span className="w-32 shrink-0 truncate text-text-primary">{edge.from}</span>
              <span className="text-signal-neutral">—{dict.radar.kinds[edge.kind]}→</span>
              <span className="truncate text-text-primary">{edge.to}</span>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title={dict.radar.graphEmpty} />
      )}
      <p className="mt-6 text-[13px] text-text-faint">
        {locale === 'zh-CN'
          ? '关系数据：种子知识网络 + AI 实体抽取持续挂接。'
          : 'Relations: seeded knowledge network, continuously extended by AI entity extraction.'}
      </p>
    </main>
  )
}
