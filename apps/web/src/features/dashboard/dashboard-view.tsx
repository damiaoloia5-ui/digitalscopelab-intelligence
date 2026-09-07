import { EmptyState, SectionHeader } from '@/components/section-header'
import { EventCard } from '@/components/event-card'
import { EntityChip } from '@/components/badges'
import { SignalStatCard } from '@/components/signal-stat-card'
import { SignalRow } from '@/components/signal-row'
import { TickerStrip } from '@/components/ticker-strip'
import { hotTags, listRecentSignals } from '@/lib/data/articles'
import { latestPublishedBrief, type BriefListItem } from '@/lib/data/briefs'
import { categorySignals, dashboardStats, topEventClusters } from '@/lib/data/dashboard'
import type { SignalListItem } from '@/lib/data/articles'
import type { DashboardStats, EventCluster } from '@/lib/data/dashboard'
import { topEntities, type EntityRef } from '@/lib/data/entities'
import type { CategorySignal } from '@/lib/data/dashboard'
import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'
import { safe } from '@/lib/prisma'
import { TagChip } from '@/components/badges'

/**
 * Dashboard：终端式信号总览——趋势信号 / 重点事件 / Impact / 公司·技术关联。
 * 非新闻门户布局：数据先行、聚簇优先、AI 分层标注、诚实空态。
 */
export async function DashboardView({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const [stats, signals, events, entities, feed, tags, latestBrief] = await Promise.all([
    safe<DashboardStats>(dashboardStats, {
      published24h: 0,
      activeCategories24h: 0,
      eventCount48h: 0,
      activeSources: 0,
    }),
    safe<CategorySignal[]>(categorySignals, []),
    safe<EventCluster[]>(() => topEventClusters(5), []),
    safe<Array<EntityRef & { articleCount: number }>>(() => topEntities(7, 10), []),
    safe<SignalListItem[]>(() => listRecentSignals(8), []),
    safe(() => hotTags(10), [] as Awaited<ReturnType<typeof hotTags>>),
    safe<BriefListItem | null>(latestPublishedBrief, null),
  ])

  const hasEntities = entities.length > 0
  const hasEvents = events.length > 0

  return (
    <div>
      <TickerStrip signals={signals} locale={locale} dict={dict} />

      <main className="mx-auto max-w-[1440px] px-6 py-8">
        {/* Hero：DSTI 校准空态 + 真实信号统计 */}
        <section className="grid gap-4 lg:grid-cols-[1.2fr_2fr]">
          <div className="flex flex-col justify-between rounded border border-line bg-bg-raised p-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-widest text-text-faint">
                {dict.dashboard.dstiTitle}
              </p>
              <p className="mt-3 font-display text-xl font-semibold text-text-primary">
                {dict.dashboard.dstiPendingTitle}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-text-secondary">
                {dict.dashboard.dstiPendingBody}
              </p>
            </div>
            <a
              className="mt-4 inline-flex w-fit items-center gap-1 font-mono text-xs text-accent hover:underline"
              href={localePath(locale, '/methodology')}
            >
              {dict.dashboard.dstiMethodology} →
            </a>
          </div>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <SignalStatCard
              label={dict.dashboard.statsPublished}
              value={stats.published24h}
              locale={locale}
            />
            <SignalStatCard
              label={dict.dashboard.statsCategories}
              value={stats.activeCategories24h}
              locale={locale}
            />
            <SignalStatCard
              label={dict.dashboard.statsEvents}
              value={stats.eventCount48h}
              locale={locale}
            />
            <SignalStatCard
              label={dict.dashboard.statsSources}
              value={stats.activeSources}
              locale={locale}
            />
          </div>
        </section>

        {/* 主体：事件流 + 分析栏 */}
        <div className="mt-10 grid gap-8 lg:grid-cols-[2fr_1fr]">
          <section>
            <SectionHeader
              kicker="EVENTS"
              title={dict.dashboard.eventsTitle}
              subtitle={dict.dashboard.eventsSubtitle}
            />
            {hasEvents ? (
              <div className="grid gap-3 md:grid-cols-2">
                {events.map((event) => (
                  <EventCard key={event.clusterKey} event={event} locale={locale} dict={dict} />
                ))}
              </div>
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

          {/* 分析侧栏：最新简报 + Impact + 实体关联 */}
          <aside className="space-y-6">
            {latestBrief && (
              <a
                href={localePath(locale, `/brief/${latestBrief.briefDate}`)}
                className="block rounded border border-accent/30 bg-accent/5 p-5 transition-colors hover:border-accent/60"
              >
                <p className="font-mono text-[11px] uppercase tracking-widest text-text-faint">
                  {dict.daily.latest}
                </p>
                <p className="mt-2 font-mono text-sm text-accent">{latestBrief.briefDate}</p>
                <p className="mt-1 text-xs text-text-secondary">{dict.daily.view} →</p>
              </a>
            )}

            <section className="rounded border border-line bg-bg-raised p-5">
              <p className="font-mono text-[11px] uppercase tracking-widest text-text-faint">
                {dict.dashboard.impactTitle}
              </p>
              <p className="mt-2 text-sm font-medium text-text-secondary">
                {dict.dashboard.impactPendingTitle}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-text-faint">
                {dict.dashboard.impactPendingBody}
              </p>
            </section>

            <section className="rounded border border-line bg-bg-raised p-5">
              <p className="font-mono text-[11px] uppercase tracking-widest text-text-faint">
                {dict.dashboard.entitiesTitle}
              </p>
              {hasEntities ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {entities.map((entity) => (
                    <span key={entity.id} className="inline-flex items-center gap-1.5">
                      <EntityChip name={entity.name} type={entity.type} />
                      <span className="font-mono text-[10px] text-text-faint">
                        {entity.articleCount}
                      </span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs leading-relaxed text-text-faint">
                  {dict.dashboard.entitiesPending}
                </p>
              )}
            </section>

            {tags.length > 0 && (
              <section className="rounded border border-line bg-bg-raised p-5">
                <p className="font-mono text-[11px] uppercase tracking-widest text-text-faint">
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
          </aside>
        </div>
      </main>
    </div>
  )
}
