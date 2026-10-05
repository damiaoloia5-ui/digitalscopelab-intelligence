const TIER_CLASSES: Record<string, string> = {
  T1: 'text-accent',
  T2: 'text-text-secondary',
  T3: 'text-text-faint',
}

const TIER_DOT: Record<string, string> = {
  T1: 'bg-accent',
  T2: 'bg-text-secondary',
  T3: 'bg-text-faint',
}

/**
 * 源徽章。tierLabel=用户层人话（权威源/专业源/观察源，W1-C5）；
 * 原始 T1/T2/T3 代码保留在 title 提示与 methodology 页图例（tierNote）。
 */
export function SourceBadge({
  name,
  tier,
  tierLabel,
}: {
  name: string
  tier: string
  tierLabel?: string
}) {
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[13px]">
      <span className={`h-1.5 w-1.5 rounded-full ${TIER_DOT[tier] ?? 'bg-text-faint'}`} />
      <span className={TIER_CLASSES[tier] ?? 'text-text-faint'} title={tier}>
        {name}
        <span className="text-text-faint"> · {tierLabel ?? tier}</span>
      </span>
    </span>
  )
}

export function CategoryChip({ slug, name, href }: { slug: string; name: string; href: string }) {
  return (
    <a
      href={href}
      data-slug={slug}
      className="rounded-sm border border-line px-1.5 py-0.5 text-[13px] text-text-secondary hover:border-accent/50 hover:text-accent"
    >
      {name}
    </a>
  )
}

export function TagChip({ slug, href }: { slug: string; href: string }) {
  return (
    <a
      href={href}
      data-slug={slug}
      className="rounded-sm bg-accent/10 px-1.5 py-0.5 font-mono text-[13px] text-accent/90 hover:bg-accent/20"
    >
      #{slug}
    </a>
  )
}

export function AiBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-sm border border-accent/40 px-1.5 py-0.5 font-mono text-[12.5px] uppercase tracking-wider text-accent/90">
      <span aria-hidden>◆</span>
      {label}
    </span>
  )
}

/** 人工洞察标识（Human Insight Layer）：与 AIBadge 视觉对偶——琥珀描边 */
export function EditorBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-sm border border-signal-neutral/50 px-1.5 py-0.5 font-mono text-[12.5px] uppercase tracking-wider text-signal-neutral">
      <span aria-hidden>✎</span>
      {label}
    </span>
  )
}

const ENTITY_TYPE_LABEL: Record<string, string> = {
  COMPANY: 'CO',
  PERSON: 'PS',
  TECH: 'TC',
  PRODUCT: 'PR',
  LAB: 'LB',
}

export function EntityChip({ name, type }: { name: string; type: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-line px-2 py-1 text-xs text-text-secondary">
      <span className="font-mono text-[12.5px] text-signal-neutral">
        {ENTITY_TYPE_LABEL[type] ?? 'ET'}
      </span>
      {name}
    </span>
  )
}
