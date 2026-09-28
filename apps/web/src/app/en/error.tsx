'use client'

import { useEffect } from 'react'

import { dictionaries } from '@/lib/i18n/dictionaries'

/** INTEL-BOUNDARIES（DoD#6）：en 根路由错误边界（与 zh 同构，词典 en） */
export default function EnError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[boundary/en]', error)
  }, [error])

  const dict = dictionaries['en-US'].site
  return (
    <main className="mx-auto flex min-h-[50vh] max-w-[600px] flex-col items-center justify-center px-6 text-center">
      <p className="font-mono text-xs uppercase tracking-widest text-accent">ERROR</p>
      <h1 className="mt-3 text-xl font-semibold text-text-primary">{dict.errorTitle}</h1>
      <p className="mt-2 text-sm leading-relaxed text-text-secondary">{dict.errorDescription}</p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded border border-line px-4 py-2 text-sm text-text-primary hover:border-accent/60"
      >
        {dict.retry}
      </button>
    </main>
  )
}
