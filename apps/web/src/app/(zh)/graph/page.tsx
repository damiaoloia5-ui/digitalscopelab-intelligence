import { GraphView } from '@/features/radar/radar-views'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { pageMeta } from '@/lib/i18n/page-helpers'

export const revalidate = 300

const dict = dictionaries['zh-CN']

export const metadata = pageMeta('zh-CN', '/graph', `${dict.radar.graphTitle} · ${dict.site.name}`)

export default function Page() {
  return <GraphView locale="zh-CN" dict={dict} />
}
