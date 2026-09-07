import { RadarListView } from '@/features/radar/radar-views'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { pageMeta } from '@/lib/i18n/page-helpers'

export const revalidate = 300

const dict = dictionaries['en-US']

export const metadata = pageMeta(
  'en-US',
  '/en/technologies',
  `${dict.radar.technologiesTitle} · ${dict.site.name}`,
)

export default function Page() {
  return <RadarListView type="TECH" locale="en-US" dict={dict} />
}
