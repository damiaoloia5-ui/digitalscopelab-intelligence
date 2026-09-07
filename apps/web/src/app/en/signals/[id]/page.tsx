import { BriefView } from '@/features/brief/brief-view'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { pageMeta } from '@/lib/i18n/page-helpers'

export const revalidate = 300

const dict = dictionaries['en-US']

export default async function BriefPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const articleId = Number.parseInt(id, 10)
  if (!Number.isInteger(articleId) || articleId <= 0) {
    return <BriefView id={-1} locale="en-US" dict={dict} />
  }
  return <BriefView id={articleId} locale="en-US" dict={dict} />
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return pageMeta('en-US', `/signals/${id}`, `${dict.signals.title} #${id} · ${dict.site.name}`)
}
