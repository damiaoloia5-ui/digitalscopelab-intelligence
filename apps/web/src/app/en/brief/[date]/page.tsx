import { BriefDetailView } from '@/features/brief/brief-pages'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { pageMeta } from '@/lib/i18n/page-helpers'

export const revalidate = 300

const dict = dictionaries['en-US']

export default async function BriefDetailPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params
  return <BriefDetailView date={date} locale="en-US" dict={dict} />
}

export async function generateMetadata({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params
  return pageMeta(
    'en-US',
    `/brief/${date}`,
    `${dict.daily.issuePrefix} ${date} · ${dict.site.name}`,
  )
}
