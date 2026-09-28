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

const dict = dictionaries['en-US']

export const dynamic = 'force-dynamic'

export const metadata = pageMeta('en-US', '/search', `${dict.search.title} · ${dict.site.name}`)

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const sp = await searchParams
  return (
    <SearchView
      locale="en-US"
      dict={dict}
      query={parseStringParam(sp, 'q') ?? ''}
      page={parsePageParam(sp)}
      category={parseSlugParam(sp, 'category')}
      source={parseSlugParam(sp, 'source')}
      since={parseDateParam(sp, 'since')}
    />
  )
}
