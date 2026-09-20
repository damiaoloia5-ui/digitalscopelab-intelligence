import { EmptyState, SectionHeader } from '@/components/section-header'
import { EntityChip } from '@/components/badges'
import { SignalRow } from '@/components/signal-row'
import { TickerStrip } from '@/components/ticker-strip'
import { TrendSparkline } from '@/components/trend-sparkline'
import { hotTags, latestIngestAt, listRecentSignals } from '@/lib/data/articles'
import { latestPublishedBrief, type BriefListItem } from '@/lib/data/briefs'
import { categorySignals, dashboardStats, topEventClusters } from '@/lib/data/dashboard'
import type { SignalListItem } from '@/lib/data/articles'
import type { DashboardStats, EventCluster } from '@/lib/data/dashboard'
import { latestTopicTrends, type TopicTrendItem } from '@/lib/data/trends'
import { topEntities, type EntityRef } from '@/lib/data/entities'
import type { CategorySignal } from '@/lib/data/dashboard'
import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'
import { formatCount, formatRelative } from '@/lib/format'
import { safe } from '@/lib/prisma'
import { TagChip } from '@/components/badges'

/**
 * Dashboard：终端式信号总览。
 * Phase 6.6.3：统计压缩为 Terminal rail；页面以「今日要点」（真实聚簇头名）开场。
 * Phase 6.6.4（I1/I2/I9）：事件区改为编号 Intelligence Wire 电报流（含原文外链、
 * 单源诚实标注、why-ranked）；侧栏改为开放 rail（最新简报 / 7D 趋势 sparkline /
 * SYSTEM / 实体 / 热标签），不再堆叠圆角面板。
 */
export async function DashboardView({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const [stats, signals, events, entities, feed, tags, latestBrief, trends, ingestAt] =
    await Promise.all([
      safe<DashboardStats>(dashboardStats, {
        published24h: 0,
        activeCategories24h: 0,
        eventCount48h: 0,
        activeSources: 0,
      }),
      safe<CategorySignal[]>(categorySignals, []),
      safe<EventCluster[]>(() => topEventClusters(6), []),
      safe<Array<EntityRef & { articleCount: number }>>(() => topEntities(7, 10), []),
      safe<SignalListItem[]>(() => listRecentSignals(8), []),
      safe(() => hotTags(10), [] as Awaited<ReturnType<typeof hotTags>>),
      safe<BriefListItem | null>(latestPublishedBrief, null),
      safe<TopicTrendItem[]>(() => latestTopicTrends(6), []),
      safe<Date | null>(() => latestIngestAt(), null),
    ])

  const hasEntities = entities.length > 0
  const hasEvents = events.length > 0
  /** 今日要点：聚簇头名（totalImportance 排序，真实数据） */
  const lead = events[0] ?? null
  const leadCategory =
    lead === null
      ? null
      : locale === 'zh-CN'
        ? lead.representative.category?.nameZh
        : lead.representative.category?.nameEn
  const railKicker = 'font-mono text-[11px] uppercase tracking-widest text-text-faint'

  return (
    <div>
      <TickerStrip signals={signals} locale={locale} dict={dict} />

      <main className="mx-auto max-w-[1440px] px-6 py-8">
        {/* Terminal rail：系统状态 + DSTI 校准态（开放轨道，仅上下发丝线） */}
        <section
          aria-label={dict.dashboard.statusAria}
          className="border-y border-line font-mono text-[11px] uppercase tracking-wider text-text-faint"
        >
          <p className="flex flex-wrap items-center gap-x-5 gap-y-1 px-1 py-2">
            <span className="text-accent">STATUS</span>
            <span>
              {dict.dashboard.stripSignals}{' '}
              <span className="tabular-nums text-text-primary">
                {formatCount(stats.published24h, locale)}
              </span>
            </span>
            <span>
              {dict.dashboard.stripCategories}{' '}
              <span className="tabular-nums text-text-primary">
                {formatCount(stats.activeCategories24h, locale)}
              </span>
            </span>
            <span>
              {dict.dashboard.stripEvents}{' '}
              <span className="tabular-nums text-text-primary">
                {formatCount(stats.eventCount48h, locale)}
              </span>
            </span>
            <span>
              {dict.dashboard.stripSources}{' '}
              <span className="tabular-nums text-text-primary">
                {formatCount(stats.activeSources, locale)}
              </span>
            </span>
          </p>
          <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-dashed border-line/70 px-1 py-2">
            <span>
              <span className="text-accent">DSTI</span> · {dict.dashboard.dstiStrip}
            </span>
            <a className="text-accent hover:underline" href={localePath(locale, '/methodology')}>
              {dict.dashboard.dstiMethodology} →
            </a>
          </p>
        </section>

        {/* 今日要点：真实聚簇头名 + 判断依据徽章 + WHY 双层（I2：ranked 与 matters 分离） */}
        {lead ? (
          <a
            href={localePath(locale, `/signals/${lead.representative.id}`)}
            className="mt-6 block rounded border border-accent/30 bg-bg-raised p-6 transition-colors hover:border-accent/60"
          >
            <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-mono text-[11px] uppercase tracking-widest text-text-faint">
              <span className="text-accent">{dict.dashboard.leadKicker}</span>
              <span>{formatRelative(lead.representative.publishedAt, locale)}</span>
            </p>
            <h1 className="mt-3 font-display text-2xl font-semibold leading-snug text-text-primary">
              {lead.representative.title}
            </h1>
            <p className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-text-faint">
              {lead.representative.importanceScore !== null && (
                <span className="rounded border border-line/80 px-1.5 py-0.5">
                  {dict.common.importance}{' '}
                  <span className="tabular-nums text-text-primary">
                    {Math.round(lead.representative.importanceScore)}
                  </span>
                </span>
              )}
              {lead.representative.importance?.confidence != null && (
                <span className="rounded border border-line/80 px-1.5 py-0.5">
                  {dict.signals.importanceConfidence}{' '}
                  <span className="tabular-nums text-text-primary">
                    {Math.round(lead.representative.importance.confidence * 100)}%
                  </span>
                </span>
              )}
              <span className="rounded border border-line/80 px-1.5 py-0.5">
                {lead.representative.source.tier} · {dict.dashboard.leadBasisSource}
              </span>
              <span className="rounded border border-line/80 px-1.5 py-0.5 text-signal-neutral">
                {lead.sourceCount} {dict.dashboard.eventsSources}
                {lead.sourceCount === 1 && ` · ${dict.dashboard.singleSourceNote}`}
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 ${
                  lead.representative.importance?.aiAssessed
                    ? 'border-accent/40 text-accent'
                    : 'border-line/80'
                }`}
              >
                {lead.representative.importance?.aiAssessed
                  ? dict.signals.importanceAiOn
                  : dict.signals.importanceAiOff}
              </span>
              {leadCategory && (
                <span className="rounded border border-line/80 px-1.5 py-0.5">{leadCategory}</span>
              )}
              {/* 非交互提示：方法论入口见上方 DSTI 轨道链接（避免 a 嵌套 a 的非法结构） */}
              <span
                className="rounded border border-line/80 px-1.5 py-0.5"
                title={dict.dashboard.dstiMethodology}
              >
                ?
              </span>
            </p>
            {lead.representative.importance && (
              <p className="mt-4 text-sm leading-relaxed text-text-secondary">
                <span className="font-mono text-[11px] uppercase tracking-wider text-text-faint">
                  {dict.dashboard.whyRankedKicker} ·{' '}
                </span>
                {lead.representative.importance.reason ??
                  lead.representative.importance.factors
                    .map(
                      (factor) =>
                        `${factorLabelShort(dict, factor.key)} ${
                          factor.contribution >= 0 ? '+' : ''
                        }${Math.round(factor.contribution)}`,
                    )
                    .join(' · ')}
              </p>
            )}
            <p className="mt-2 text-sm leading-relaxed text-text-secondary">
              <span className="font-mono text-[11px] uppercase tracking-wider text-text-faint">
                {dict.dashboard.whyMattersKicker} ·{' '}
              </span>
              {lead.representative.summaryShort ?? (
                <span className="text-xs text-text-faint">{dict.dashboard.whyMattersPending}</span>
              )}
            </p>
          </a>
        ) : (
          <section className="mt-6 rounded border border-line bg-bg-raised p-6">
            <p className={railKicker + ' text-accent'}>{dict.dashboard.leadKicker}</p>
            <h1 className="mt-3 font-display text-xl font-semibold text-text-primary">
              {dict.dashboard.leadEmptyTitle}
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-text-secondary">
              {dict.dashboard.leadEmptyBody}
            </p>
          </section>
        )}

        {/* 主体：Wire 电报流 + 信号流｜侧栏 rail */}
        <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[2fr_1fr]">
          <section>
            {/* I1：Intelligence Wire——编号电报流替代事件卡网格 */}
            <SectionHeader
              kicker={dict.dashboard.wireKicker}
              title={dict.dashboard.eventsTitle}
              subtitle={dict.dashboard.eventsSubtitle}
              action={
                <a
                  className="font-mono text-xs text-accent hover:underline"
                  href={localePath(locale, '/signals')}
                >
                  {dict.common.viewAll} →
                </a>
              }
            />
            {hasEvents ? (
              <ol className="border-t border-line">
                {events.map((event, index) => {
                  const rep = event.representative
                  return (
                    <li
                      key={event.clusterKey}
                      className="border-b border-line py-4 hover:bg-bg-raised/40"
                    >
                      <div className="flex items-baseline gap-3">
                        <span className="shrink-0 font-mono text-xs tabular-nums text-accent">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10.5px] uppercase tracking-wider text-text-faint">
                            <span>{formatRelative(rep.publishedAt, locale)}</span>
                            <span>
                              {rep.source.name} · {rep.source.tier}
                            </span>
                          </p>
                          <a
                            href={localePath(locale, `/signals/${rep.id}`)}
                            className="mt-0.5 block text-sm font-medium leading-snug text-text-primary hover:text-accent"
                          >
                            {rep.title}
                          </a>
                          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10.5px] text-text-faint">
                            {rep.importanceScore !== null && (
                              <span>
                                {dict.common.importance}{' '}
                                <span className="tabular-nums text-text-primary">
                                  {Math.round(rep.importanceScore)}
                                </span>
                              </span>
                            )}
                            <span className="text-signal-neutral">
                              {event.sourceCount} {dict.dashboard.eventsSources}
                              {event.sourceCount === 1 && ` · ${dict.dashboard.singleSourceNote}`}
                            </span>
                            <span>
                              {rep.importance?.aiAssessed
                                ? dict.signals.importanceAiOn
                                : dict.signals.importanceAiOff}
                            </span>
                          </p>
                          {rep.importance?.reason && (
                            <p className="mt-1 line-clamp-1 text-xs text-text-secondary">
                              ↳ {rep.importance.reason}
                            </p>
                          )}
                        </div>
                        <a
                          href={rep.url}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="shrink-0 font-mono text-[10.5px] text-text-faint hover:text-accent"
                        >
                          ↗
                        </a>
                      </div>
                    </li>
                  )
                })}
              </ol>
            ) : (
              <EmptyState title={dict.dashboard.eventsEmpty} />
            )}

            <div className="mt-10">
              <SectionHeader
                kicker="SIGNAL FEED"
                title={dict.dashboard.feedTitle}
                subtitle={dict.dashboard.feedSubtitle}
                action={
                  <a
                    className="font-mono text-xs text-accent hover:underline"
                    href={localePath(locale, '/signals')}
                  >
                    {dict.common.viewAll} →
                  </a>
                }
              />
              {feed.length > 0 ? (
                <div className="border-t border-line">
                  {feed.map((item) => (
                    <SignalRow key={item.id} item={item} locale={locale} dict={dict} />
                  ))}
                </div>
              ) : (
                <EmptyState title={dict.dashboard.feedEmpty} />
              )}
            </div>
          </section>

          {/* 侧栏 rail（I1/I9）：开放轨道，非 stacked panels */}
          <aside className="space-y-7">
            {latestBrief && (
              <section className="border-t border-line pt-3">
                <p className={railKicker}>{dict.daily.latest}</p>
                <a
                  href={localePath(locale, `/brief/${latestBrief.briefDate}`)}
                  className="mt-2 flex items-baseline justify-between gap-3 hover:text-accent"
                >
                  <span className="font-mono text-sm text-accent">{latestBrief.briefDate}</span>
                  <span className="font-mono text-[11px] text-text-faint">{dict.daily.view} →</span>
                </a>
              </section>
            )}

            {trends.length > 0 ? (
              <section className="border-t border-line pt-3">
                <p className={railKicker}>{dict.dashboard.trendRail}</p>
                <ul className="mt-2 space-y-1.5">
                  {trends.map((trend) => (
                    <li
                      key={trend.topicSlug}
                      className="flex items-center justify-between gap-3 font-mono text-[11px]"
                    >
                      <span className="min-w-0 flex-1 truncate text-text-secondary">
                        {trend.label}
                      </span>
                      <TrendSparkline series={trend.series} delta={trend.delta} />
                      {(trend.delta ?? 0) !== 0 && (
                        <span
                          className={`w-8 shrink-0 text-right tabular-nums ${
                            (trend.delta ?? 0) > 0 ? 'text-accent' : 'text-text-faint'
                          }`}
                        >
                          {(trend.delta ?? 0) > 0 ? '+' : ''}
                          {Math.round(trend.delta ?? 0)}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <section className="border-t border-line pt-3">
                <p className={railKicker}>{dict.dashboard.trendRail}</p>
                <p className="mt-2 font-mono text-[11px] text-text-faint">
                  {dict.dashboard.trendEmpty}
                </p>
              </section>
            )}

            <section className="border-t border-line pt-3">
              <p className={railKicker}>{dict.dashboard.systemRail}</p>
              <ul className="mt-2 space-y-1 font-mono text-[11px] text-text-faint">
                {ingestAt && (
                  <li>
                    {dict.dashboard.systemLastIngest}{' '}
                    <span className="text-text-secondary">{formatRelative(ingestAt, locale)}</span>
                  </li>
                )}
                <li>
                  {dict.dashboard.stripSources}{' '}
                  <span className="tabular-nums text-text-secondary">
                    {formatCount(stats.activeSources, locale)}
                  </span>
                </li>
                <li>{dict.dashboard.systemImpactOff}</li>
              </ul>
            </section>

            {hasEntities && (
              <section className="border-t border-line pt-3">
                <p className={railKicker}>{dict.dashboard.entitiesRail}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {entities.map((entity) => (
                    <span key={entity.id} className="inline-flex items-center gap-1.5">
                      <EntityChip name={entity.name} type={entity.type} />
                      <span className="font-mono text-[10px] text-text-faint">
                        {entity.articleCount}
                      </span>
                    </span>
                  ))}
                </div>
              </section>
            )}

            {tags.length > 0 && (
              <section className="border-t border-line pt-3">
                <p className={railKicker}>{dict.signals.hotTags}</p>
                <div className="mt-2 flex flex-wrap gap-2">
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
          </aside>
        </div>
      </main>
    </div>
  )
}

/** WHY RANKED 无 reason 时的因子短标签（真实 factors） */
function factorLabelShort(dict: Dictionary, key: string): string {
  const map: Record<string, string> = {
    sourceTier: dict.signals.factorSourceTier,
    multiSource: dict.signals.factorMultiSource,
    recency: dict.signals.factorRecency,
    aiConfidence: dict.signals.factorAiConfidence,
    base: dict.signals.factorBase,
  }
  return map[key] ?? key
}
