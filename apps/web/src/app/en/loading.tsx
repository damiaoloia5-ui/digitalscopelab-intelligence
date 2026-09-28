import { dictionaries } from '@/lib/i18n/dictionaries'

/** INTEL-BOUNDARIES（DoD#6）：en 根加载态（与 zh 同构） */
export default function EnLoading() {
  const dict = dictionaries['en-US'].site
  return (
    <main className="mx-auto max-w-[900px] px-6 py-10" aria-busy>
      <p className="font-mono text-xs text-text-secondary">{dict.loading}</p>
      <div className="mt-6 space-y-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className="animate-pulse space-y-2">
            <div className="h-3 w-24 rounded bg-bg-raised" />
            <div className="h-5 w-3/4 rounded bg-bg-raised" />
            <div className="h-3 w-1/2 rounded bg-bg-raised" />
          </div>
        ))}
      </div>
    </main>
  )
}
