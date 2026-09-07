import { DashboardView } from '@/features/dashboard/dashboard-view'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { pageMeta } from '@/lib/i18n/page-helpers'

export const revalidate = 300

const dict = dictionaries['zh-CN']

export const metadata = pageMeta(
  'zh-CN',
  '/',
  `${dict.site.name} · ${dict.site.tagline}`,
  dict.site.description,
)

export default function DashboardPage() {
  return <DashboardView locale="zh-CN" dict={dict} />
}
