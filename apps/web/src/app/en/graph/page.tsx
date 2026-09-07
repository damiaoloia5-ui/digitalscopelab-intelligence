import { GraphView } from '@/features/radar/radar-views'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { pageMeta } from '@/lib/i18n/page-helpers'

export const revalidate = 300

const dict = dictionaries['en-US']

export const metadata = pageMeta('en-US', '/graph', `${dict.radar.graphTitle} · ${dict.site.name}`)

export default function Page() {
  return <GraphView locale="en-US" dict={dict} />
}
