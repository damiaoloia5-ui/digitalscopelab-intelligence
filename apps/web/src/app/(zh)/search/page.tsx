import { SearchView } from '@/features/search/search-view'
import { dictionaries } from '@/lib/i18n/dictionaries'
import {
  pageMeta,
  parsePageParam,
  parseStringParam,
  parseSlugParam,
  parseDateParam,
  type RawSearchParams,
} from '@/lib/i18n/page-helpers'

const dict = dictionaries['zh-CN']

export const dynamic = 'force-dynamic'

export const metadata = pageMeta('zh-CN', '/search', `${dict.search.title} · ${dict.site.name}`)

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const sp = await searchParams
  return (
    <SearchView
      locale="zh-CN"
      dict={dict}
      query={parseStringParam(sp, 'q') ?? ''}
      page={parsePageParam(sp)}
      category={parseSlugParam(sp, 'category')}
      source={parseSlugParam(sp, 'source')}
      since={parseDateParam(sp, 'since')}
    />
  )
}
