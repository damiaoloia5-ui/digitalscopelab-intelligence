import { SourceBadge } from '@/components/badges'
import { formatRelative } from '@/lib/format'
import type { EventCluster } from '@/lib/data/dashboard'
import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'

/** 重点事件卡：聚簇代表 + 来源数 + 摘要首句（AI 标注）。 */
export function EventCard({
  event,
  locale,
  dict,
}: {
  event: EventCluster
  locale: Locale
  dict: Dictionary
}) {
  const { representative } = event
  return (
    <a
      href={localePath(locale, `/signals/${representative.id}`)}
      className="block rounded border border-line bg-bg-raised p-4 transition-colors hover:border-accent/40"
    >
      <div className="flex items-center justify-between gap-3">
        <SourceBadge name={representative.source.name} tier={representative.source.tier} />
        <span className="font-mono text-[11px] text-text-faint">
          {formatRelative(representative.publishedAt, locale)}
        </span>
      </div>
      <h3 className="mt-2.5 line-clamp-2 text-sm font-medium leading-snug text-text-primary">
        {representative.title}
      </h3>
      {representative.summaryShort && (
        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-text-secondary">
          {representative.summaryShort}
        </p>
      )}
      <div className="mt-3 flex items-center gap-3 font-mono text-[11px] text-text-faint">
        {event.sourceCount > 1 && (
          <span className="text-signal-neutral">
            {event.sourceCount} {dict.dashboard.eventsSources}
          </span>
        )}
        {representative.importanceScore !== null && (
          <span>
            {dict.common.importance} {Math.round(representative.importanceScore)}
          </span>
        )}
      </div>
    </a>
  )
}
