import type { Dictionary } from '@/lib/i18n/dictionaries'

/** 方法论页：DSTI 定位 / 评分因子（t1 实现口径） / 基线与趋势语义 / 局限 / 免责（静态双语）。 */
export function MethodologyView({ dict, updated }: { dict: Dictionary; updated: string }) {
  const sections: Array<{ title: string; body: string }> = [
    { title: dict.methodology.positioningTitle, body: dict.methodology.positioningBody },
    { title: dict.methodology.factorsTitle, body: dict.methodology.factorsBody },
    { title: dict.methodology.baselineTitle, body: dict.methodology.baselineBody },
    { title: dict.methodology.limitationsTitle, body: dict.methodology.limitationsBody },
  ]
  return (
    <main className="mx-auto max-w-[760px] px-6 py-10">
      <p className="font-mono text-[11px] uppercase tracking-widest text-text-faint">METHODOLOGY</p>
      <h1 className="mt-2 font-display text-2xl font-semibold text-text-primary">
        {dict.methodology.title}
      </h1>
      <p className="mt-1 font-mono text-xs text-text-faint">
        {dict.methodology.updated}: {updated}
      </p>

      <div className="mt-8 space-y-8">
        {sections.map((section) => (
          <section key={section.title}>
            <h2 className="font-display text-base font-semibold text-text-primary">
              {section.title}
            </h2>
            <p className="mt-2 text-sm leading-7 text-text-secondary">{section.body}</p>
          </section>
        ))}
      </div>

      <p className="mt-10 rounded border border-signal-neutral/40 bg-signal-neutral/5 px-4 py-3 text-xs leading-relaxed text-signal-neutral">
        {dict.methodology.disclaimer}
      </p>
    </main>
  )
}
