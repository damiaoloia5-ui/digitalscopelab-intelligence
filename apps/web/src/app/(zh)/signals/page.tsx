import { SignalsView } from '@/features/signals/signals-view'
import { dictionaries } from '@/lib/i18n/dictionaries'
import {
  pageMeta,
  parsePageParam,
  parseStringParam,
  type RawSearchParams,
} from '@/lib/i18n/page-helpers'

const dict = dictionaries['zh-CN']

export const metadata = pageMeta('zh-CN', '/signals', `${dict.signals.title} · ${dict.site.name}`)

export default async function SignalsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const sp = await searchParams
  return (
    <SignalsView
      locale="zh-CN"
      dict={dict}
      page={parsePageParam(sp)}
      sort={parseStringParam(sp, 'sort') === 'recent' ? 'recent' : 'importance'}
      categorySlug={parseStringParam(sp, 'category')}
    />
  )
}
