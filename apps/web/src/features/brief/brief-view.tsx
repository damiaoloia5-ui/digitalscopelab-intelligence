import { notFound } from 'next/navigation'
import {
  AiBadge,
  CategoryChip,
  EditorBadge,
  EntityChip,
  SourceBadge,
  TagChip,
} from '@/components/badges'
import { EmptyState, SectionHeader } from '@/components/section-header'
import { ImportancePanel, SignalRow } from '@/components/signal-row'
import {
  getBriefById,
  listClusterMates,
  listRecentByCategorySlug,
  type SignalListItem,
} from '@/lib/data/articles'
import { articleInsights, type InsightItem } from '@/lib/data/briefs'
import { impactForArticle, type ArticleImpact } from '@/lib/data/dashboard'
import { entitiesForArticle, type EntityRef } from '@/lib/data/entities'
import { formatDateTime } from '@/lib/format'
import type { Dictionary } from '@/lib/i18n/dictionaries'
import type { Locale } from '@/lib/i18n/locales'
import { localePath } from '@/lib/i18n/routing'
import { Markdown } from '@/lib/markdown'
import { buildDevPrompt } from '@/lib/data/ecosystem'
import { toolsForCategory } from '@/config/ecosystem-tools'
import { safe } from '@/lib/prisma'

/**
 * Intelligence Brief 详情：来源 / AI 摘要 / 影响分析 / 实体关联 / 原文链接
 * + 人工洞察（EditorBadge，与 AI 内容分层标注）。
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

  const [clusterMates, entities, impact, insights] = await Promise.all([
    safe(
      () => (brief.clusterKey ? listClusterMates(brief.clusterKey, brief.id) : Promise.resolve([])),
      [] as Awaited<ReturnType<typeof listClusterMates>>,
    ),
    safe<EntityRef[]>(() => entitiesForArticle(brief.id), []),
    safe<ArticleImpact | null>(() => impactForArticle(brief.id), null),
    safe<InsightItem[]>(() => articleInsights(brief.id), []),
  ])

  const categoryName = locale === 'zh-CN' ? brief.category?.nameZh : brief.category?.nameEn
  const relatedCategory =
    brief.category && clusterMates.length < 5
      ? await safe(
          () => listRecentByCategorySlug(brief.category!.slug, brief.id, 5),
          [] as SignalListItem[],
        )
      : []
  const importancePanelId = `importance-detail-${brief.id}`

  return (
    <main className="mx-auto max-w-[760px] px-6 py-10">
      {/* Phase 6.6.4：面包屑（内容网络入口之一） */}
      <nav
        aria-label="breadcrumb"
        className="flex flex-wrap items-center gap-2 font-mono text-[13px] text-text-faint"
      >
        <a href={localePath(locale, '/')} className="hover:text-accent">
          {dict.breadcrumb.home}
        </a>
        <span aria-hidden>/</span>
        <a href={localePath(locale, '/signals')} className="hover:text-accent">
          {dict.breadcrumb.signals}
        </a>
        <span aria-hidden>/</span>
        <span className="max-w-[40ch] truncate text-text-faint/80">{brief.title}</span>
      </nav>

      {/* 元信息栏 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line pb-4 font-mono text-[13px] text-text-faint">
        <SourceBadge
          name={brief.source.name}
          tier={brief.source.tier}
          tierLabel={
            dict.signals.tierShort[brief.source.tier as keyof typeof dict.signals.tierShort]
          }
        />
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

      {/* I3：CONTEXT · 事件上下文 + SOURCE · 来源（开放双栏，无盒） */}
      <section className="mt-6 grid grid-cols-1 gap-x-10 gap-y-5 border-y border-line py-4 md:grid-cols-2">
        <div>
          <p className="font-mono text-[13px] uppercase tracking-widest text-text-faint">
            {dict.brief.contextKicker}
          </p>
          <dl className="mt-2 space-y-1 font-mono text-[13px] text-text-faint">
            <div className="flex gap-2">
              <dt className="w-20 shrink-0">{dict.brief.metaPublished}</dt>
              <dd className="text-text-secondary">
                {formatDateTime(brief.publishedAt, locale)} UTC
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-20 shrink-0">{dict.brief.metaFetched}</dt>
              <dd className="text-text-secondary">{formatDateTime(brief.fetchedAt, locale)} UTC</dd>
            </div>
            {brief.clusterKey && (
              <div className="flex gap-2">
                <dt className="w-20 shrink-0">{dict.brief.metaClusterSize}</dt>
                <dd className="text-text-secondary">
                  {clusterMates.length + 1}
                  {clusterMates.length + 1 === 1 && ` · ${dict.dashboard.singleSourceNote}`}
                </dd>
              </div>
            )}
            <div className="flex gap-2">
              <dt className="w-20 shrink-0">{dict.brief.metaLanguage}</dt>
              <dd className="text-text-secondary">{brief.language.toUpperCase()}</dd>
            </div>
          </dl>
        </div>
        <div>
          <p className="font-mono text-[13px] uppercase tracking-widest text-text-faint">
            {dict.brief.sourceKicker}
          </p>
          <div className="mt-2 space-y-1.5 font-mono text-[13px]">
            <a
              href={localePath(locale, `/sources/${brief.source.code}`)}
              className="text-text-secondary hover:text-accent"
            >
              {brief.source.name} · {brief.source.tier} →
            </a>
            <div>
              <a
                href={brief.source.homeUrl ?? brief.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="text-text-faint hover:text-accent"
              >
                {dict.brief.sourceHome}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* I3/I11：RANKING · 评分依据（真实 signals.importance，无则诚实空态） */}
      <section className="mt-6">
        <div className="flex items-center gap-3">
          <p className="font-mono text-[13px] uppercase tracking-widest text-text-faint">
            {dict.brief.rankingKicker}
          </p>
          <span className="h-px min-w-6 flex-1 bg-line" aria-hidden />
          <a
            href={localePath(locale, '/methodology')}
            className="font-mono text-[13px] text-text-faint hover:text-accent"
          >
            {dict.dashboard.dstiMethodology} →
          </a>
        </div>
        {brief.importance ? (
          <div className="mt-2">
            <ImportancePanel
              importance={brief.importance}
              item={brief}
              locale={locale}
              dict={dict}
              id={importancePanelId}
            />
          </div>
        ) : (
          <p className="mt-2 font-mono text-[13px] text-text-faint">
            {dict.signals.importanceAiOff} · heuristic-v2
          </p>
        )}
      </section>

      {/* AI 摘要卡 */}
      <section className="mt-8 rounded border border-line bg-bg-raised p-5">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[13px] uppercase tracking-widest text-text-faint">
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
        {impact?.source === 'IMPACT' ? (
          <div className="space-y-3">
            {[
              { label: dict.briefImpact.industry, text: impact.industry },
              { label: dict.briefImpact.developer, text: impact.developer },
              { label: dict.briefImpact.futureWatch, text: impact.futureWatch },
            ].map((block) => (
              <div key={block.label} className="rounded border border-line bg-bg-raised p-4">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[13px] uppercase tracking-wider text-text-faint">
                    {block.label}
                  </p>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[12.5px] text-text-faint">
                      {dict.briefImpact.confidence} {(impact.confidence * 100).toFixed(0)}%
                    </span>
                    <AiBadge label={dict.common.aiGenerated} />
                  </div>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-text-primary">{block.text}</p>
              </div>
            ))}
          </div>
        ) : impact?.source === 'SUMMARY' && impact.keyPoints.length > 0 ? (
          <ul className="space-y-3">
            {impact.keyPoints.map((point, index) => (
              <li
                key={index}
                className="flex items-start gap-3 rounded border border-line bg-bg-raised p-4"
              >
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-signal-neutral" />
                <div className="flex-1">
                  <p className="text-sm leading-relaxed text-text-primary">{point.text}</p>
                  <p className="mt-1.5 font-mono text-[12.5px] text-text-faint">
                    {dict.briefImpact.confidence} {(point.confidence * 100).toFixed(0)}%
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={dict.brief.impactPendingTitle} body={dict.brief.impactPendingBody} />
        )}
      </section>

      {/* 人工洞察（Human Insight Layer：EditorBadge 与 AI 内容分层） */}
      {insights.length > 0 && (
        <section className="mt-8">
          <SectionHeader kicker="HUMAN INSIGHT" title={dict.daily.editorInsights} />
          <div className="space-y-3">
            {insights.map((insight) => (
              <div
                key={insight.id}
                className="rounded border border-signal-neutral/30 bg-signal-neutral/5 p-4"
              >
                <div className="flex items-center gap-2">
                  <EditorBadge label={dict.insightKinds[insight.kind]} />
                  <span className="font-mono text-[12.5px] text-text-faint">
                    {insight.authorName}
                  </span>
                </div>
                <div className="mt-2">
                  <Markdown content={insight.bodyMarkdown} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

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
            <span className="font-mono text-[13px] uppercase tracking-wider text-text-faint">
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
        <p className="mt-3 text-center text-[13px] leading-relaxed text-text-faint">
          {dict.brief.originalDisclaimer}
        </p>
      </section>

      {/* DevPrompt（生态关联：信号 → 开发提示词，模板化非 AI） */}
      <section className="mt-8">
        <SectionHeader
          kicker="DEVPROMPT"
          title={dict.devprompt.title}
          subtitle={dict.devprompt.subtitle}
        />
        <pre className="overflow-x-auto rounded border border-line bg-bg-raised p-4 font-mono text-xs leading-6 text-text-secondary">
          {buildDevPrompt(
            {
              title: brief.title,
              url: brief.url,
              sourceName: brief.source.name,
              tags: brief.tags,
              entities: entities.map((entity) => entity.name),
            },
            locale === 'zh-CN' ? 'zh' : 'en',
          )}
        </pre>
        <p className="mt-1 font-mono text-[12.5px] text-text-faint">
          {dict.devprompt.api}: <code>/api/devprompt/{brief.id}</code>
        </p>
      </section>

      {toolsForCategory(brief.category?.slug).length > 0 && (
        <section className="mt-8">
          <SectionHeader kicker="TOOLS" title={dict.toolsSection.title} />
          <div className="flex flex-wrap gap-2">
            {toolsForCategory(brief.category?.slug).map((tool) => (
              <a
                key={tool.url}
                href={tool.url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded border border-line bg-bg-raised px-3 py-2 text-xs text-text-secondary hover:border-accent/40 hover:text-accent"
              >
                {locale === 'zh-CN' ? tool.descriptionZh : tool.descriptionEn}
              </a>
            ))}
          </div>
        </section>
      )}

      {/* I3/I10：TIMELINE（多源才画）+ CLUSTER + 同分类 RELATED——继续追踪网络 */}
      <section className="mt-10">
        <SectionHeader
          kicker="CLUSTER"
          title={dict.brief.clusterTitle}
          subtitle={`${clusterMates.length + 1} ${dict.brief.clusterSources}`}
        />
        {clusterMates.length > 0 ? (
          <>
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
            <div className="mt-4 border-t border-line pt-3">
              <p className="font-mono text-[13px] uppercase tracking-widest text-text-faint">
                {dict.brief.timelineKicker}
              </p>
              <ol className="mt-2 space-y-1.5 font-mono text-[13px]">
                {[brief, ...clusterMates]
                  .slice()
                  .sort((a, b) => a.publishedAt.getTime() - b.publishedAt.getTime())
                  .map((item) => (
                    <li key={item.id} className="flex flex-wrap items-baseline gap-x-3">
                      <span className="tabular-nums text-text-faint">
                        {formatDateTime(item.publishedAt, locale)}
                      </span>
                      <span className="text-text-secondary">{item.source.name}</span>
                      <a
                        href={localePath(locale, `/signals/${item.id}`)}
                        className="min-w-0 flex-1 truncate text-text-faint hover:text-accent"
                      >
                        {item.title}
                      </a>
                    </li>
                  ))}
              </ol>
            </div>
          </>
        ) : (
          <EmptyState title={dict.brief.clusterEmpty} />
        )}
      </section>

      {relatedCategory.length > 0 && (
        <section className="mt-10">
          <SectionHeader kicker="RELATED" title={dict.brief.relatedKicker} />
          <div className="border-t border-line">
            {relatedCategory.map((item) => (
              <SignalRow key={item.id} item={item} locale={locale} dict={dict} />
            ))}
          </div>
        </section>
      )}
    </main>
  )
}
