import { DashboardView } from '@/features/dashboard/dashboard-view'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { pageMeta } from '@/lib/i18n/page-helpers'

export const revalidate = 300

const dict = dictionaries['en-US']

export const metadata = pageMeta(
  'en-US',
  '/',
  `${dict.site.name} · ${dict.site.tagline}`,
  dict.site.description,
)

export default function DashboardPage() {
  return <DashboardView locale="en-US" dict={dict} />
}
