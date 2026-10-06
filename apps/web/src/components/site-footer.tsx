import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'

import { ecoFooterGroups, ecoFooterLabel } from '@/lib/eco-footer'

import { EcoLinks } from './eco-links'

export function SiteFooter({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto grid max-w-[1440px] gap-6 px-6 py-8 text-xs text-text-faint md:grid-cols-3">
        <div>
          <p className="font-mono uppercase tracking-widest text-text-secondary">
            {dict.footer.ecosystem}
          </p>
          {/* W1.1/Task B：统一生态 Footer（契约镜像四分组；EcoLinks 在 localhost
              运行时映射本地评审端口，生产行为不变） */}
          <div className="mt-2 space-y-2">
            {ecoFooterGroups.map((group) => (
              <div key={group.id}>
                <p className="text-[11px] uppercase tracking-wider">
                  {ecoFooterLabel(group, locale)}
                </p>
                <EcoLinks
                  className="mt-1 space-y-1"
                  links={group.links.map((link) => ({
                    label: ecoFooterLabel(link, locale),
                    href: link.url,
                  }))}
                />
              </div>
            ))}
          </div>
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
