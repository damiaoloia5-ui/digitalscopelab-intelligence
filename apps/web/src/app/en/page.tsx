import { dictionaries } from '@/lib/i18n/dictionaries'

export default function EnHomePage() {
  const dict = dictionaries['en-US']
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 px-6">
      <p className="font-mono text-xs tracking-[0.3em] text-text-faint">
        DIGITALSCOPE INTELLIGENCE
      </p>
      <h1 className="max-w-2xl text-center font-display text-4xl font-semibold">
        {dict.site.tagline}
      </h1>
      <p className="max-w-md text-center text-sm text-text-secondary">{dict.home.note}</p>
      <p className="font-mono text-xs text-text-faint">{dict.home.phase}</p>
    </main>
  )
}
