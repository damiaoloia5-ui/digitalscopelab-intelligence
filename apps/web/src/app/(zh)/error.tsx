'use client'

import { useEffect } from 'react'

import { dictionaries } from '@/lib/i18n/dictionaries'

/**
 * INTEL-BOUNDARIES（DoD#6）：zh 根路由错误边界。
 * 数据层 safe() 在页面级吞错为空态；这里兜底渲染期/未捕获异常——
 * 不再让失败静默成空白页。
 */
export default function ZhError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[boundary/zh]', error)
  }, [error])

  const dict = dictionaries['zh-CN'].site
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
