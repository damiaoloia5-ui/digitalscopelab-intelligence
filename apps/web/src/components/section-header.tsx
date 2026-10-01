import type { ReactNode } from 'react'

export function SectionHeader({
  kicker,
  title,
  subtitle,
  action,
  as = 'h2',
}: {
  kicker?: string
  title: string
  subtitle?: string
  action?: ReactNode
  /** Phase 6.5.1：页面主标题用 h1（语义层级，视觉不变） */
  as?: 'h1' | 'h2'
}) {
  const Heading = as
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        {kicker && (
          <p className="font-mono text-[13px] uppercase tracking-widest text-text-faint">
            {kicker}
          </p>
        )}
        <Heading className="mt-1 font-display text-lg font-semibold text-text-primary">
          {title}
        </Heading>
        {subtitle && <p className="mt-1 text-xs text-text-secondary">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string
  body?: string
  action?: ReactNode
}) {
  return (
    <div className="rounded border border-dashed border-line px-5 py-8 text-center">
      <p className="text-sm text-text-secondary">{title}</p>
      {body && (
        <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-text-faint">{body}</p>
      )}
      {action && <div className="mt-3 text-xs">{action}</div>}
    </div>
  )
}
