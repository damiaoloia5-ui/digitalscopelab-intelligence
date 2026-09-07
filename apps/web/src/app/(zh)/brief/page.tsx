import { BriefListView } from '@/features/brief/brief-pages'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { pageMeta } from '@/lib/i18n/page-helpers'

export const revalidate = 300

const dict = dictionaries['zh-CN']

export const metadata = pageMeta('zh-CN', '/brief', `${dict.briefList.title} · ${dict.site.name}`)

export default function BriefListPage() {
  return <BriefListView locale="zh-CN" dict={dict} />
}
