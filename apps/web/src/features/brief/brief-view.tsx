import { notFound } from 'next/navigation'
import { AiBadge, CategoryChip, EntityChip, SourceBadge, TagChip } from '@/components/badges'
import { EmptyState, SectionHeader } from '@/components/section-header'
import { SignalRow } from '@/components/signal-row'
import { getBriefById, listClusterMates } from '@/lib/data/articles'
import { entitiesForArticle, type EntityRef } from '@/lib/data/entities'
import { impactPointsForArticle, type ImpactPoint } from '@/lib/data/dashboard'
import { formatDateTime } from '@/lib/format'
import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'
import { safe } from '@/lib/prisma'

/**
 * Intelligence Brief 详情：来源 / AI 摘要 / 影响分析 / 实体关联 / 原文链接。
 * 摘要与影响分析缺失时呈现诚实空态（不伪造 AI 内容）。
 */
export async function BriefView({
  id,
  locale,
  dict,
}: {
  id: number
  locale: Locale
  dict: Dictionary
}) {
  const brief = await safe(() => getBriefById(id), null)
  if (!brief) notFound()

  const [clusterMates, entities, impact] = await Promise.all([
    safe(
      () => (brief.clusterKey ? listClusterMates(brief.clusterKey, brief.id) : Promise.resolve([])),
      [] as Awaited<ReturnType<typeof listClusterMates>>,
    ),
    safe<EntityRef[]>(() => entitiesForArticle(brief.id), []),
    safe<ImpactPoint[] | null>(() => impactPointsForArticle(brief.id), null),
  ])

  const categoryName = locale === 'zh-CN' ? brief.category?.nameZh : brief.category?.nameEn

  return (
    <main className="mx-auto max-w-[760px] px-6 py-10">
      {/* 元信息栏 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line pb-4 font-mono text-[11px] text-text-faint">
        <SourceBadge name={brief.source.name} tier={brief.source.tier} />
        <time>{formatDateTime(brief.publishedAt, locale)} UTC</time>
        <span>LANG {brief.language.toUpperCase()}</span>
        {categoryName && brief.category && (
          <CategoryChip
            slug={brief.category.slug}
            name={categoryName}
            href={localePath(locale, `/categories/${brief.category.slug}`)}
          />
        )}
        {brief.importanceScore !== null && (
          <span>
            {dict.common.importance} {Math.round(brief.importanceScore)}
          </span>
        )}
      </div>

      <h1 className="mt-6 font-display text-2xl font-semibold leading-snug text-text-primary">
        {brief.title}
      </h1>
      {brief.author && <p className="mt-2 font-mono text-xs text-text-faint">{brief.author}</p>}

      {/* AI 摘要卡 */}
      <section className="mt-8 rounded border border-line bg-bg-raised p-5">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[11px] uppercase tracking-widest text-text-faint">
            {dict.brief.summaryTitle}
          </p>
          {brief.summaryShort && <AiBadge label={dict.common.aiGenerated} />}
        </div>
        {brief.summaryShort ? (
          <p className="mt-3 text-sm leading-7 text-text-primary">{brief.summaryShort}</p>
        ) : (
          <div className="mt-3">
            <p className="text-sm text-text-secondary">{dict.brief.summaryPendingTitle}</p>
            <p className="mt-2 text-xs leading-relaxed text-text-faint">
              {dict.brief.summaryPendingBody}
            </p>
          </div>
        )}
      </section>

      {/* 影响分析 */}
      <section className="mt-6">
        <SectionHeader kicker="IMPACT" title={dict.brief.impactTitle} />
        {impact && impact.length > 0 ? (
          <ul className="space-y-3">
            {impact.map((point, index) => (
              <li
                key={index}
                className="flex items-start gap-3 rounded border border-line bg-bg-raised p-4"
              >
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-signal-neutral" />
                <div className="flex-1">
                  <p className="text-sm leading-relaxed text-text-primary">{point.text}</p>
                  <p className="mt-1.5 font-mono text-[10px] text-text-faint">
                    {dict.brief.impactConfidence} {(point.confidence * 100).toFixed(0)}%
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={dict.brief.impactPendingTitle} body={dict.brief.impactPendingBody} />
        )}
      </section>

      {/* 实体关联 */}
      <section className="mt-8">
        <SectionHeader kicker="ENTITIES" title={dict.brief.entitiesTitle} />
        {entities.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {entities.map((entity) => (
              <EntityChip key={entity.id} name={entity.name} type={entity.type} />
            ))}
          </div>
        ) : (
          <EmptyState title={dict.brief.entitiesEmpty} />
        )}
      </section>

      {/* 标签 + 原文 */}
      <section className="mt-8 border-t border-line pt-6">
        {brief.tags.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-text-faint">
              {dict.brief.metaTags}
            </span>
            {brief.tags.map((tag) => (
              <TagChip key={tag} slug={tag} href={localePath(locale, `/tags/${tag}`)} />
            ))}
          </div>
        )}
        <a
          href={brief.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="flex items-center justify-center rounded border border-accent/60 bg-accent/10 px-5 py-3 font-medium text-accent transition-colors hover:bg-accent/20"
        >
          {dict.brief.originalCta} ↗
        </a>
        <p className="mt-3 text-center text-[11px] leading-relaxed text-text-faint">
          {dict.brief.originalDisclaimer}
        </p>
      </section>

      {/* 同聚簇报道 */}
      <section className="mt-10">
        <SectionHeader kicker="CLUSTER" title={dict.brief.clusterTitle} />
        {clusterMates.length > 0 ? (
          <div className="border-t border-line">
            {clusterMates.map((mate) => (
              <SignalRow
                key={mate.id}
                item={mate}
                locale={locale}
                dict={dict}
                showImportance={false}
              />
            ))}
          </div>
        ) : (
          <EmptyState title={dict.brief.clusterEmpty} />
        )}
      </section>
    </main>
  )
}
