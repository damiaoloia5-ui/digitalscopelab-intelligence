import { SourceView } from '@/features/sources/source-view'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { pageMeta } from '@/lib/i18n/page-helpers'
import { notFound } from 'next/navigation'

const dict = dictionaries['en-US']

export default async function SourcePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  if (!/^[a-z0-9-]{1,32}$/.test(code)) notFound()
  return <SourceView code={code} locale="en-US" dict={dict} />
}

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  return pageMeta('en-US', `/sources/${code}`, `${dict.sources.title} ${code} · ${dict.site.name}`)
}
