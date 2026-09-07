import { MethodologyView } from '@/features/methodology/methodology-view'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { pageMeta } from '@/lib/i18n/page-helpers'

const dict = dictionaries['en-US']

export const metadata = pageMeta(
  'en-US',
  '/methodology',
  `${dict.methodology.title} · ${dict.site.name}`,
)

export default function MethodologyPage() {
  return <MethodologyView dict={dict} updated="2026-09-07" />
}
