'use client'

import { useState } from 'react'
import { AiBadge, CategoryChip, SourceBadge, TagChip } from '@/components/badges'
import { formatRelative } from '@/lib/format'
import type { ImportanceBreakdown, SignalListItem } from '@/lib/data/articles'
import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'

/**
 * 信号行：时间(mono) · 标题 · 来源徽标 · 分类 · 标签 · 重要度 · AI 标注。
 * Phase 6.6.2：重要度数字可展开解读（signals.importance 真实数据）。
 * Phase 6.6.3（D3）：双层解释——默认层为可扫描的判断徽章
 * （置信档位 / 信源层级 / 多源或单一 / 时效 / AI 状态），
 * 评分因子明细收进第二级「评分明细」；均为真实字段，不显示内部推理链。
 */
function factorLabel(dict: Dictionary, key: string): string {
  const map: Record<string, string> = {
    sourceTier: dict.signals.factorSourceTier,
    multiSource: dict.signals.factorMultiSource,
    recency: dict.signals.factorRecency,
    aiConfidence: dict.signals.factorAiConfidence,
    base: dict.signals.factorBase,
  }
  return map[key] ?? key
}

const chipClass = 'rounded border border-line/80 px-1.5 py-0.5'

export function ImportancePanel({
  importance,
  item,
  locale,
  dict,
  id,
}: {
  importance: ImportanceBreakdown
  item: SignalListItem
  locale: Locale
  dict: Dictionary
  id: string
}) {
  const [detailOpen, setDetailOpen] = useState(false)
  const confidence = importance.confidence
  const confidenceBucket =
    confidence === null
      ? null
      : confidence >= 0.75
        ? dict.signals.importanceConfHigh
        : confidence >= 0.5
          ? dict.signals.importanceConfMedium
          : dict.signals.importanceConfLow
  const multiSource = importance.factors.some((factor) => factor.key === 'multiSource')

  return (
    <div
      id={id}
      className="mt-2 space-y-2.5 rounded border border-line bg-bg-raised/60 px-3 py-3 font-mono text-[13px] leading-relaxed text-text-secondary"
    >
      {/* 第一层：可扫描判断徽章（真实字段推导） */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className={chipClass + ' text-text-primary'}>
          {dict.common.importance} {Math.round(importance.score)}
        </span>
        {confidenceBucket && (
          <span
            className={
              chipClass + (confidence !== null && confidence >= 0.75 ? ' text-accent' : '')
            }
          >
            {confidenceBucket}
            {confidence !== null && ` ${Math.round(confidence * 100)}%`}
          </span>
        )}
        <span className={chipClass}>
          {item.source.tier} · {dict.signals.factorSourceTier}
        </span>
        <span className={chipClass + (multiSource ? ' text-signal-neutral' : '')}>
          {multiSource ? dict.signals.factorMultiSource : dict.signals.importanceSingleSource}
        </span>
        <span className={chipClass}>{formatRelative(item.publishedAt, locale)}</span>
        <span
          className={
            importance.aiAssessed ? chipClass + ' border-accent/40 text-accent' : chipClass
          }
        >
          {importance.aiAssessed ? dict.signals.importanceAiOn : dict.signals.importanceAiOff}
        </span>
      </div>

      {importance.reason && (
        <p className="break-words text-text-secondary">
          <span className="text-text-faint">{dict.signals.importanceReason}: </span>
          {importance.reason}
        </p>
      )}

      {/* 第二层：评分因子明细（按需展开） */}
      <button
        type="button"
        className="flex items-center gap-1 text-text-faint transition-colors hover:text-text-primary"
        aria-expanded={detailOpen}
        aria-controls={`${id}-detail`}
        onClick={() => setDetailOpen((open) => !open)}
      >
        {dict.signals.importanceDetail}
        <span aria-hidden className="text-[9px]">
          {detailOpen ? '▼' : '▶'}
        </span>
      </button>
      {detailOpen && (
        <div id={`${id}-detail`} className="space-y-1 border-t border-dashed border-line/70 pt-2">
          <p className="uppercase tracking-wider text-text-faint">{importance.modelVersion}</p>
          <ul className="space-y-1">
            {importance.factors.map((factor) => (
              <li key={`${factor.key}-${factor.detail}`} className="flex flex-wrap gap-x-2">
                <span className="tabular-nums text-accent">
                  {factor.contribution >= 0 ? '+' : ''}
                  {Math.round(factor.contribution)}
                </span>
                <span className="text-text-faint">{factorLabel(dict, factor.key)}</span>
                <span className="min-w-0 flex-1 break-words">{factor.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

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
  const [expanded, setExpanded] = useState(false)
  const href = localePath(locale, `/signals/${item.id}`)
  const categoryName = locale === 'zh-CN' ? item.category?.nameZh : item.category?.nameEn
  const panelId = `importance-${item.id}`
  return (
    <article className="border-b border-line px-2 py-3.5 hover:bg-bg-raised/50">
      <div className="flex items-start gap-4">
        <time className="mt-0.5 w-24 shrink-0 font-mono text-[13px] text-text-faint">
          {formatRelative(item.publishedAt, locale)}
        </time>
        <div className="min-w-0 flex-1">
          <a href={href} className="block truncate text-sm text-text-primary hover:text-accent">
            {item.title}
          </a>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <SourceBadge
              name={item.source.name}
              tier={item.source.tier}
              tierLabel={
                dict.signals.tierShort[item.source.tier as keyof typeof dict.signals.tierShort]
              }
            />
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
          <button
            type="button"
            className="mt-0.5 flex shrink-0 items-center gap-1 font-mono text-xs tabular-nums text-text-faint hover:text-text-primary"
            aria-expanded={expanded}
            aria-controls={panelId}
            aria-label={`${dict.common.importance} ${Math.round(item.importanceScore)} · ${dict.signals.importanceAria}`}
            onClick={() => setExpanded((open) => !open)}
          >
            {Math.round(item.importanceScore)}
            <span aria-hidden className="text-[9px]">
              {expanded ? '▼' : '◀'}
            </span>
          </button>
        )}
      </div>
      {expanded && item.importance && (
        <ImportancePanel
          importance={item.importance}
          item={item}
          locale={locale}
          dict={dict}
          id={panelId}
        />
      )}
    </article>
  )
}
