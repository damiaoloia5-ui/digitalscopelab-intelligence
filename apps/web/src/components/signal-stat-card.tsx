import { formatCount } from '@/lib/format'
import type { Locale } from '@/lib/i18n/locales'

/** 迷你柱状 sparkline（自绘 SVG，零依赖；values 0=最旧）。 */
export function SparkBars({
  values,
  width = 64,
  height = 20,
}: {
  values: number[]
  width?: number
  height?: number
}) {
  const max = Math.max(1, ...values)
  const barWidth = values.length > 0 ? width / values.length : width
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
      className="overflow-visible"
    >
      {values.map((value, index) => {
        const barHeight = Math.round((value / max) * (height - 2))
        return (
          <rect
            key={index}
            x={index * barWidth + barWidth * 0.2}
            y={height - barHeight}
            width={Math.max(1, barWidth * 0.6)}
            height={Math.max(1, barHeight)}
            rx={0.5}
            className="fill-accent/50"
          />
        )
      })}
    </svg>
  )
}

export function SignalStatCard({
  label,
  value,
  daily,
  locale,
}: {
  label: string
  value: number
  daily?: number[]
  locale: Locale
}) {
  return (
    <div className="rounded border border-line bg-bg-raised p-4">
      <p className="font-mono text-[11px] uppercase tracking-wider text-text-faint">{label}</p>
      <div className="mt-2 flex items-end justify-between gap-3">
        <p className="font-display text-3xl font-semibold tabular-nums text-text-primary">
          {formatCount(value, locale)}
        </p>
        {daily && <SparkBars values={daily} />}
      </div>
    </div>
  )
}
