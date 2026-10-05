import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'

import { SiteMobileNav } from './mobile-nav'

export function SiteHeader({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const other: Locale = locale === 'zh-CN' ? 'en-US' : 'zh-CN'
  // W1-C4：导航目的地单源数组（桌面 nav 与移动抽屉同源，杜绝两份清单漂移）。
  // D4（radar 裁定）：technologies/companies 公开（真实数据支撑）；
  // graph 隐藏（0.13 不暴露，无 Coming Soon 卡）。
  const navLinks = [
    { href: localePath(locale, '/'), label: dict.nav.dashboard },
    { href: localePath(locale, '/signals'), label: dict.nav.signals },
    { href: localePath(locale, '/brief'), label: dict.nav.brief },
    { href: localePath(locale, '/technologies'), label: dict.nav.technologies },
    { href: localePath(locale, '/companies'), label: dict.nav.companies },
    { href: localePath(locale, '/methodology'), label: dict.nav.methodology },
  ]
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
          {navLinks.map((link) => (
            <a
              key={link.href}
              className="rounded px-2.5 py-1.5 hover:bg-bg-raised hover:text-text-primary"
              href={link.href}
            >
              {link.label}
            </a>
          ))}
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
          {/* W1-C4：<md 档导航入口（六个目的地此前在窄屏整体消失，功能性不可用） */}
          <SiteMobileNav
            links={navLinks}
            searchHref={localePath(locale, '/search')}
            searchLabel={dict.nav.search}
            languageHref={localePath(other, '/')}
            languageCode={dict.nav.languageCode}
            languageLabel={locale === 'zh-CN' ? 'English' : '中文'}
            menuLabel={dict.nav.menu}
            closeLabel={dict.nav.close}
          />
        </div>
      </div>
    </header>
  )
}
