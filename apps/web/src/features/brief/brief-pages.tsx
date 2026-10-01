import { notFound } from 'next/navigation'
import { AiBadge, EditorBadge } from '@/components/badges'
import { EmptyState, SectionHeader } from '@/components/section-header'
import {
  articlesByIds,
  getPublishedBrief,
  latestPublishedBrief,
  listPublishedBriefs,
  type BriefDetailData,
  type BriefListItem,
} from '@/lib/data/briefs'
import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'
import { Markdown } from '@/lib/markdown'
import { safe } from '@/lib/prisma'

/** /brief：已发布简报列表（按日期倒序）。 */
export async function BriefListView({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const briefs = await safe<BriefListItem[]>(() => listPublishedBriefs(1, 50), [])
  return (
    <main className="mx-auto max-w-[900px] px-6 py-10">
      {/* Phase 6.6.4 P1：列表页主标题恒为 h1（空态也不例外） */}
      <SectionHeader
        as="h1"
        kicker="DAILY BRIEF"
        title={dict.briefList.title}
        subtitle={dict.briefList.subtitle}
      />
      {briefs.length > 0 ? (
        <div className="border-t border-line">
          {briefs.map((brief) => (
            <a
              key={brief.briefDate}
              href={localePath(locale, `/brief/${brief.briefDate}`)}
              className="flex items-center justify-between border-b border-line px-2 py-4 hover:bg-bg-raised/50"
            >
              <span className="font-mono text-sm text-accent">{brief.briefDate}</span>
              <span className="ml-4 flex-1 truncate text-sm text-text-primary">
                {locale === 'zh-CN' ? (brief.titleZh ?? '') : (brief.titleEn ?? '')}
              </span>
              <span className="font-mono text-xs text-text-faint">→</span>
            </a>
          ))}
        </div>
      ) : (
        <EmptyState title={dict.briefList.empty} body={dict.ticker.empty} />
      )}
    </main>
  )
}

/** /brief/[date]：单期简报——正式情报简报版式（Phase 6.6.3 D4）：
 * 刊头（双规线 + 日期 + 内联指标）· 分节轨道（编号 rail + 排级列表）·
 * 人工洞察左规线注记。去结构化 Markdown 输出感，保留 Terminal Noir。 */
export async function BriefDetailView({
  date,
  locale,
  dict,
}: {
  date: string
  locale: Locale
  dict: Dictionary
}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) notFound()
  const brief = await safe<BriefDetailData | null>(() => getPublishedBrief(date), null)
  if (!brief) notFound()

  const refIds = [...new Set(brief.sections.flatMap((section) => section.articleRefs ?? []))].slice(
    0,
    20,
  )
  const refs = await safe(
    () => articlesByIds(refIds),
    [] as Awaited<ReturnType<typeof articlesByIds>>,
  )
  const refMap = new Map(refs.map((ref) => [ref.id, ref.title]))
  const latest = await safe(latestPublishedBrief, null)

  const title = locale === 'zh-CN' ? brief.titleZh : brief.titleEn
  /** I8：BRIEF INDEX（真实分节，锚点跳转；1440+ 侧栏） */
  const indexItems = brief.sections.map((section, index) => ({
    id: `brief-section-${section.kind.toLowerCase()}`,
    number: String(index + 1).padStart(2, '0'),
    label: dict.daily.sections[section.kind as keyof typeof dict.daily.sections] ?? section.title,
  }))
  return (
    <div className="mx-auto max-w-[1080px] px-6">
      <div className="grid grid-cols-1 gap-10 xl:grid-cols-[200px_minmax(0,1fr)]">
        <aside className="hidden xl:block">
          <nav
            aria-label={dict.daily.briefIndex}
            className="sticky top-8 border-t border-line pt-3"
          >
            <p className="font-mono text-[13px] uppercase tracking-widest text-text-faint">
              {dict.daily.briefIndex}
            </p>
            <ul className="mt-3 space-y-2">
              {indexItems.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="flex items-baseline gap-2 font-mono text-[13px] text-text-faint hover:text-accent"
                  >
                    <span className="tabular-nums">{item.number}</span>
                    <span className="min-w-0 truncate">{item.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
        <main className="max-w-[780px] py-10">
          {/* 刊头：报头式双规线（粗+细）+ 日期 + 内联指标（无盒） */}
          <header>
            <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-mono text-[13px] uppercase tracking-widest text-text-faint">
              <span className="text-accent">{dict.daily.issuePrefix}</span>
              {brief.metricsSnapshot && (
                <span>
                  {brief.metricsSnapshot.articles ?? 0} {dict.daily.metricsArticles} ·{' '}
                  {brief.metricsSnapshot.clusters ?? 0} {dict.daily.metricsClusters}
                </span>
              )}
            </p>
            <h1 className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 font-display text-3xl font-semibold tracking-tight text-text-primary">
              {title || dict.briefList.title}
              <span className="font-mono text-base font-normal text-accent">{brief.briefDate}</span>
            </h1>
            <div className="mt-4 border-t-2 border-text-primary/70" aria-hidden />
            <div className="mt-[3px] border-t border-line" aria-hidden />
          </header>

          {brief.editorNote && (
            <div className="mt-6 border-l-2 border-signal-neutral/60 pl-4">
              <EditorBadge label={dict.insightKinds.EDITOR_NOTE} />
              <div className="mt-1.5">
                <Markdown content={brief.editorNote} />
              </div>
            </div>
          )}

          {/* 分节：编号轨道 + 标题 + 规线，正文走出版层级而非盒子 */}
          {brief.sections.map((section, index) => (
            <section
              key={section.id}
              id={`brief-section-${section.kind.toLowerCase()}`}
              className="mt-9 scroll-mt-6"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs tabular-nums text-accent">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h2 className="font-display text-lg font-semibold text-text-primary">
                  {dict.daily.sections[section.kind as keyof typeof dict.daily.sections] ??
                    section.title}
                </h2>
                {section.aiGenerated && <AiBadge label={dict.daily.aiDraft} />}
                <span className="h-px min-w-6 flex-1 bg-line" aria-hidden />
              </div>
              <div className="mt-2.5">
                <Markdown content={section.bodyMarkdown} />
              </div>
              {section.articleRefs && section.articleRefs.length > 0 && (
                <ul className="mt-2 space-y-1.5">
                  {section.articleRefs
                    .filter((id) => refMap.has(id))
                    .map((id, refIndex) => (
                      <li key={id} className="flex items-baseline gap-2.5 text-sm">
                        <span className="w-5 shrink-0 text-right font-mono text-[13px] tabular-nums text-text-faint">
                          {String(refIndex + 1).padStart(2, '0')}
                        </span>
                        <a
                          className="text-text-secondary underline-offset-2 hover:text-accent hover:underline"
                          href={localePath(locale, `/signals/${id}`)}
                        >
                          {refMap.get(id)}
                        </a>
                      </li>
                    ))}
                </ul>
              )}
            </section>
          ))}

          {brief.insights.length > 0 && (
            <section className="mt-10">
              <SectionHeader kicker="HUMAN INSIGHT" title={dict.daily.editorInsights} />
              <div className="space-y-4">
                {brief.insights.map((insight) => (
                  <div key={insight.id} className="border-l-2 border-signal-neutral/60 pl-4">
                    <div className="flex items-center gap-2">
                      <EditorBadge label={dict.insightKinds[insight.kind]} />
                      <span className="font-mono text-[12.5px] text-text-faint">
                        {insight.authorName}
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <Markdown content={insight.bodyMarkdown} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 收尾双规线（与刊头呼应） */}
          <div className="mt-10 border-t-2 border-text-primary/70" aria-hidden />
          <div className="mt-[3px] border-t border-line" aria-hidden />
          <div className="mt-4 flex items-center justify-between font-mono text-xs">
            <a className="text-accent hover:underline" href={localePath(locale, '/brief')}>
              ← {dict.daily.back}
            </a>
            {latest && latest.briefDate !== brief.briefDate && (
              <a
                className="text-text-secondary hover:text-accent"
                href={localePath(locale, `/brief/${latest.briefDate}`)}
              >
                {dict.daily.latest} →
              </a>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
