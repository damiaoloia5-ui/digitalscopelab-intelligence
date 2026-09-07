import { RadarDetailView } from '@/features/radar/radar-views'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { pageMeta } from '@/lib/i18n/page-helpers'

export const revalidate = 300

const dict = dictionaries['en-US']

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return <RadarDetailView type="COMPANY" slug={slug} locale="en-US" dict={dict} />
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return pageMeta('en-US', '/en/companies/' + slug, `${slug} · ${dict.site.name}`)
}
