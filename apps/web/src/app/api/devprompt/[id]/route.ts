import { NextResponse } from 'next/server'
import { buildDevPrompt } from '@/lib/data/ecosystem'
import { getBriefById } from '@/lib/data/articles'
import { entitiesForArticle } from '@/lib/data/entities'

export const revalidate = 300

/**
 * DevPrompt 关联契约端点：由信号生成开发提示词（模板化，非 AI）。
 * ?format=text 返回纯文本，默认 JSON。
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const articleId = Number.parseInt(id, 10)
  if (!Number.isInteger(articleId) || articleId <= 0) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'invalid id' } },
      { status: 400 },
    )
  }

  const brief = await getBriefById(articleId).catch(() => null)
  if (!brief) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'signal not found' } },
      { status: 404 },
    )
  }
  const entities = await entitiesForArticle(articleId).catch(() => [])
  const locale = new URL(request.url).searchParams.get('lang') === 'en' ? 'en' : 'zh'
  const prompt = buildDevPrompt(
    {
      title: brief.title,
      url: brief.url,
      sourceName: brief.source.name,
      tags: brief.tags,
      entities: entities.map((entity) => entity.name),
    },
    locale,
  )
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin

  if (new URL(request.url).searchParams.get('format') === 'text') {
    return new NextResponse(prompt, {
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    })
  }
  return NextResponse.json(
    { id: articleId, url: `${siteUrl}/signals/${articleId}`, prompt },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  )
}
