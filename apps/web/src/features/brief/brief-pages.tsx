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
      <SectionHeader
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

/** /brief/[date]：单期简报（五段结构 + 人工洞察 + AI 起草标注）。 */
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
  return (
    <main className="mx-auto max-w-[760px] px-6 py-10">
      <p className="font-mono text-[11px] uppercase tracking-widest text-text-faint">
        {dict.daily.issuePrefix} · {brief.briefDate}
      </p>
      <h1 className="mt-2 font-display text-2xl font-semibold text-text-primary">
        {title || `${dict.briefList.title} ${brief.briefDate}`}
      </h1>
      {brief.metricsSnapshot && (
        <p className="mt-2 font-mono text-[11px] text-text-faint">
          {brief.metricsSnapshot.articles ?? 0} {dict.daily.metricsArticles} ·{' '}
          {brief.metricsSnapshot.clusters ?? 0} {dict.daily.metricsClusters}
        </p>
      )}
      {brief.editorNote && (
        <div className="mt-4 rounded border border-signal-neutral/30 bg-signal-neutral/5 p-4">
          <EditorBadge label={dict.insightKinds.EDITOR_NOTE} />
          <div className="mt-2">
            <Markdown content={brief.editorNote} />
          </div>
        </div>
      )}

      {brief.sections.map((section) => (
        <section key={section.id} className="mt-8">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-text-primary">
              {dict.daily.sections[section.kind as keyof typeof dict.daily.sections] ??
                section.title}
            </h2>
            {section.aiGenerated && <AiBadge label={dict.daily.aiDraft} />}
          </div>
          <div className="mt-1">
            <Markdown content={section.bodyMarkdown} />
          </div>
          {section.articleRefs && section.articleRefs.length > 0 && (
            <ul className="mt-2 space-y-1 border-l border-line pl-4">
              {section.articleRefs
                .filter((id) => refMap.has(id))
                .map((id) => (
                  <li key={id} className="text-sm">
                    <a
                      className="text-text-secondary hover:text-accent"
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
          <div className="space-y-3">
            {brief.insights.map((insight) => (
              <div
                key={insight.id}
                className="rounded border border-signal-neutral/30 bg-signal-neutral/5 p-4"
              >
                <div className="flex items-center gap-2">
                  <EditorBadge label={dict.insightKinds[insight.kind]} />
                  <span className="font-mono text-[10px] text-text-faint">
                    {insight.authorName}
                  </span>
                </div>
                <div className="mt-2">
                  <Markdown content={insight.bodyMarkdown} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="mt-10 flex items-center justify-between border-t border-line pt-4 font-mono text-xs">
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
  )
}
