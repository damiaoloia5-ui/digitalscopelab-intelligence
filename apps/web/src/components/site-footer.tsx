import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'

const ECOSYSTEM_LINKS: Array<{ labelKey: keyof Dictionary['footer']; href: string }> = [
  { labelKey: 'main', href: 'https://digitalscopelab.com' },
  { labelKey: 'blog', href: 'https://blog.digitalscopelab.com' },
  { labelKey: 'diagram', href: 'https://diagram.digitalscopelab.com' },
]

export function SiteFooter({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto grid max-w-[1440px] gap-6 px-6 py-8 text-xs text-text-faint md:grid-cols-3">
        <div>
          <p className="font-mono uppercase tracking-widest text-text-secondary">
            {dict.footer.ecosystem}
          </p>
          <ul className="mt-2 space-y-1">
            {ECOSYSTEM_LINKS.map((link) => (
              <li key={link.href}>
                <a className="hover:text-text-secondary" href={link.href}>
                  {dict.footer[link.labelKey]}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-mono text-text-secondary">{dict.site.name}</p>
          <p className="mt-2 leading-relaxed">{dict.footer.cadence}</p>
        </div>
        <div className="md:text-right">
          <p>{dict.footer.disclaimer}</p>
          <p className="mt-2">
            <a className="hover:text-text-secondary" href={localePath(locale, '/methodology')}>
              {dict.methodology.title}
            </a>
          </p>
        </div>
      </div>
    </footer>
  )
}
