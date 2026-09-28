'use client'

import { useEffect } from 'react'

import { dictionaries } from '@/lib/i18n/dictionaries'

/** INTEL-BOUNDARIES：全局兜底错误边界（layout 级——根 error 未捕获时） */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[boundary/global]', error)
  }, [error])

  const dict = dictionaries['zh-CN'].site
  return (
    <html lang="zh-CN">
      <body style={{ fontFamily: 'system-ui, sans-serif', margin: 0 }}>
        <main
          style={{
            maxWidth: 600,
            margin: '20vh auto 0',
            padding: '0 24px',
            textAlign: 'center',
          }}
        >
          <p style={{ fontSize: 12, letterSpacing: '0.1em', color: '#e11d48' }}>ERROR</p>
          <h1 style={{ fontSize: 20, marginTop: 12 }}>{dict.errorTitle}</h1>
          <p style={{ fontSize: 14, color: '#64748b', marginTop: 8 }}>{dict.errorDescription}</p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 24,
              padding: '8px 16px',
              borderRadius: 6,
              border: '1px solid #cbd5e1',
              background: 'transparent',
              cursor: 'pointer',
            }}
          >
            {dict.retry}
          </button>
        </main>
      </body>
    </html>
  )
}
