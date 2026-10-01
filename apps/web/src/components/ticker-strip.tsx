import type { CategorySignal } from '@/lib/data/dashboard'
import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'

/** 顶部分类信号条：24h 真实计数（无数据时诚实占位，不做假滚动）。 */
export function TickerStrip({
  signals,
  locale,
  dict,
}: {
  signals: CategorySignal[]
  locale: Locale
  dict: Dictionary
}) {
  const active = signals.filter((s) => s.count24h > 0)
  return (
    <div className="border-b border-line bg-bg-raised/60">
      <div className="mx-auto flex h-8 max-w-[1440px] items-center gap-4 overflow-x-auto px-6 font-mono text-[13px]">
        <span className="shrink-0 uppercase tracking-wider text-text-faint">
          {dict.ticker.label}
        </span>
        {active.length === 0 ? (
          <span className="shrink-0 text-text-faint">{dict.ticker.empty}</span>
        ) : (
          active.map((signal) => (
            <span key={signal.slug} className="flex shrink-0 items-center gap-1.5">
              <span className="text-text-secondary">
                {locale === 'zh-CN' ? signal.nameZh : signal.nameEn}
              </span>
              <span className="text-accent">{signal.count24h}</span>
              <span className="text-line">|</span>
            </span>
          ))
        )}
        <span className="ml-auto shrink-0 text-text-faint">{dict.common.batchUpdated}</span>
      </div>
    </div>
  )
}
