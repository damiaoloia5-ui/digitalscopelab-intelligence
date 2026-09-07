import { AiBadge, CategoryChip, SourceBadge, TagChip } from '@/components/badges'
import { formatRelative } from '@/lib/format'
import type { SignalListItem } from '@/lib/data/articles'
import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'

/** 信号行：时间(mono) · 标题 · 来源徽标 · 分类 · 标签 · 重要度 · AI 标注 */
export function SignalRow({
  item,
  locale,
  dict,
  showImportance = true,
}: {
  item: SignalListItem
  locale: Locale
  dict: Dictionary
  showImportance?: boolean
}) {
  const href = localePath(locale, `/signals/${item.id}`)
  const categoryName = locale === 'zh-CN' ? item.category?.nameZh : item.category?.nameEn
  return (
    <article className="flex items-start gap-4 border-b border-line px-2 py-3.5 hover:bg-bg-raised/50">
      <time className="mt-0.5 w-24 shrink-0 font-mono text-[11px] text-text-faint">
        {formatRelative(item.publishedAt, locale)}
      </time>
      <div className="min-w-0 flex-1">
        <a href={href} className="block truncate text-sm text-text-primary hover:text-accent">
          {item.title}
        </a>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <SourceBadge name={item.source.name} tier={item.source.tier} />
          {item.category && categoryName && (
            <CategoryChip
              slug={item.category.slug}
              name={categoryName}
              href={localePath(locale, `/categories/${item.category.slug}`)}
            />
          )}
          {item.tags.slice(0, 3).map((tag) => (
            <TagChip key={tag} slug={tag} href={localePath(locale, `/tags/${tag}`)} />
          ))}
          {item.summaryShort && <AiBadge label={dict.common.aiGenerated} />}
        </div>
      </div>
      {showImportance && item.importanceScore !== null && (
        <span className="mt-0.5 shrink-0 font-mono text-xs tabular-nums text-text-faint">
          {Math.round(item.importanceScore)}
        </span>
      )}
    </article>
  )
}
