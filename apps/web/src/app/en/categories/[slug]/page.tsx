import { SignalsView } from '@/features/signals/signals-view'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { pageMeta, parsePageParam, type RawSearchParams } from '@/lib/i18n/page-helpers'

const dict = dictionaries['en-US']

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<RawSearchParams>
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams])
  return (
    <SignalsView
      locale="en-US"
      dict={dict}
      page={parsePageParam(sp)}
      sort={parseStringParamSafe(sp) === 'recent' ? 'recent' : 'importance'}
      categorySlug={slug}
    />
  )
}

function parseStringParamSafe(sp: RawSearchParams): string | undefined {
  const raw = Array.isArray(sp.sort) ? sp.sort[0] : sp.sort
  return typeof raw === 'string' ? raw : undefined
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return pageMeta(
    'en-US',
    `/categories/${slug}`,
    `${dict.taxonomy.categoryTitle} ${slug} · ${dict.site.name}`,
  )
}
