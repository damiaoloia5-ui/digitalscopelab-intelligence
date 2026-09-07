import { MethodologyView } from '@/features/methodology/methodology-view'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { pageMeta } from '@/lib/i18n/page-helpers'

const dict = dictionaries['zh-CN']

export const metadata = pageMeta(
  'zh-CN',
  '/methodology',
  `${dict.methodology.title} · ${dict.site.name}`,
)

export default function MethodologyPage() {
  return <MethodologyView dict={dict} updated="2026-09-07" />
}
