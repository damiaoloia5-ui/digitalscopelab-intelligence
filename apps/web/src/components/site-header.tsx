import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'

export function SiteHeader({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const other: Locale = locale === 'zh-CN' ? 'en-US' : 'zh-CN'
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-4 px-4 min-w-0 sm:gap-6 sm:px-6">
        <a href={localePath(locale, '/')} className="flex items-center gap-2.5 min-w-0 shrink">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-accent/60 font-mono text-[12.5px] font-medium text-accent">
            DS
          </span>
          <span className="truncate font-display text-sm font-semibold tracking-wide">
            DigitalScope <span className="text-accent">Intelligence</span>
          </span>
        </a>
        <nav className="ml-4 hidden items-center gap-1 text-sm text-text-secondary md:flex">
          <a
            className="rounded px-2.5 py-1.5 hover:bg-bg-raised hover:text-text-primary"
            href={localePath(locale, '/')}
          >
            {dict.nav.dashboard}
          </a>
          <a
            className="rounded px-2.5 py-1.5 hover:bg-bg-raised hover:text-text-primary"
            href={localePath(locale, '/signals')}
          >
            {dict.nav.signals}
          </a>
          <a
            className="rounded px-2.5 py-1.5 hover:bg-bg-raised hover:text-text-primary"
            href={localePath(locale, '/brief')}
          >
            {dict.nav.brief}
          </a>
          {/* D4（radar 裁定）：technologies/companies 公开（真实数据支撑）；
              graph 隐藏（0.13 不暴露，无 Coming Soon 卡） */}
          <a
            className="rounded px-2.5 py-1.5 hover:bg-bg-raised hover:text-text-primary"
            href={localePath(locale, '/technologies')}
          >
            {dict.nav.technologies}
          </a>
          <a
            className="rounded px-2.5 py-1.5 hover:bg-bg-raised hover:text-text-primary"
            href={localePath(locale, '/companies')}
          >
            {dict.nav.companies}
          </a>
          <a
            className="rounded px-2.5 py-1.5 hover:bg-bg-raised hover:text-text-primary"
            href={localePath(locale, '/methodology')}
          >
            {dict.nav.methodology}
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a
            href={localePath(locale, '/search')}
            aria-label={dict.nav.search}
            className="whitespace-nowrap rounded border border-line px-2.5 py-1 font-mono text-xs text-text-secondary hover:border-accent/50 hover:text-text-primary"
          >
            ⌕ <span className="hidden sm:inline">{dict.nav.search}</span>
          </a>
          <a
            href={localePath(other, '/')}
            aria-label={locale === 'zh-CN' ? 'English' : '中文'}
            className="whitespace-nowrap rounded border border-line px-2 py-1 font-mono text-xs text-text-secondary hover:border-accent/50 hover:text-text-primary"
          >
            {dict.nav.languageCode}
          </a>
        </div>
      </div>
    </header>
  )
}
