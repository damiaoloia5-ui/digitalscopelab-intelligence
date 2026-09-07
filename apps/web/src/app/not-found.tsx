import { dictionaries } from '@/lib/i18n/dictionaries'
import { localePath } from '@/lib/i18n/routing'

const zh = dictionaries['zh-CN']
const en = dictionaries['en-US']

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-[760px] flex-col items-center justify-center gap-3 px-6">
      <p className="font-mono text-xs tracking-[0.3em] text-text-faint">404</p>
      <h1 className="font-display text-xl font-semibold text-text-primary">{zh.notFound.title}</h1>
      <p className="text-sm text-text-secondary">{zh.notFound.body}</p>
      <p className="text-xs text-text-faint">
        {en.notFound.title} — {en.notFound.body}
      </p>
      <div className="mt-3 flex gap-3 font-mono text-xs">
        <a className="text-accent hover:underline" href={localePath('zh-CN', '/')}>
          {zh.common.backHome}
        </a>
        <a className="text-accent hover:underline" href={localePath('en-US', '/')}>
          {en.common.backHome}
        </a>
      </div>
    </main>
  )
}
