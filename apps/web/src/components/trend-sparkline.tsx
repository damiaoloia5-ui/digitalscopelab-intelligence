/**
 * TrendSparkline（I9）：真实 TopicTrend 序列的迷你趋势条。
 * 纯 SVG、零依赖；序列不足 3 点时不绘制（不造假曲线），仅返回 null。
 * 颜色随 delta 方向：升 accent / 降中性灰。
 */
export function TrendSparkline({
  series,
  delta,
  width = 64,
  height = 18,
}: {
  series: number[]
  delta: number | null
  width?: number
  height?: number
}) {
  if (series.length < 3) return null
  const max = Math.max(...series)
  const min = Math.min(...series)
  const span = max - min || 1
  const barWidth = width / series.length
  const up = (delta ?? 0) >= 0
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
      className="shrink-0"
    >
      {series.map((value, index) => {
        const barHeight = Math.max(1.5, ((value - min) / span) * (height - 2))
        return (
          <rect
            key={index}
            x={index * barWidth + barWidth * 0.18}
            y={height - barHeight}
            width={Math.max(1, barWidth * 0.64)}
            height={barHeight}
            rx={0.5}
            className={up ? 'fill-accent/70' : 'fill-text-faint/50'}
          />
        )
      })}
    </svg>
  )
}
