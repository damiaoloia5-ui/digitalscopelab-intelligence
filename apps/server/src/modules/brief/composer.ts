import type { PrismaClient } from '@dsl-intelligence/database'

export interface BriefClusterArticle {
  id: number
  title: string
  url: string
  sourceName: string
  importanceScore: number | null
  summaryShort: string | null
  publishedAt: Date
  /** Phase 6.5.2 判断解释（signals.importance；null = 未评分） */
  importanceSignals: {
    score: number
    confidence: number
    factors: Array<{ key: string; detail: string; contribution: number }>
    aiAssessed: boolean
  } | null
}

export interface BriefCluster {
  clusterKey: string
  articles: BriefClusterArticle[]
  sourceCount: number
}

export interface TrendLine {
  label: string
  count: number
  delta: number
}

export interface SkeletonSection {
  kind:
    | 'LEAD'
    | 'TOP_SIGNALS'
    | 'INDUSTRY_IMPACT'
    | 'DEVELOPER_IMPACT'
    | 'FUTURE_WATCH'
    | 'READING_LIST'
  sectionOrder: number
  title: string
  bodyMarkdown: string
  articleRefs: number[]
  aiGenerated: boolean
}

const FACTOR_LABEL_ZH: Record<string, string> = {
  sourceTier: '来源层级',
  multiSource: '多源确认',
  recency: '时效',
  aiConfidence: 'AI 影响分析',
  base: '基线',
}

/**
 * Phase 6.5.5：判断化简报骨架（诚实路径，无 AI 文案）。
 * TOP STORIES = importance 排序聚簇 + 为什么重要（因子解释 + 置信度）；
 * WATCHING = 单源高潜（明确标注「尚未多源确认」）；
 * TRENDS = TrendService 传入的 7 日对比；QUICK READS = 次级聚簇清单。
 * 原始文章链接全部保留在 LEAD/ TOP 条目内。
 */
export function composeSkeletonSections(
  clusters: BriefCluster[],
  trends: TrendLine[] = [],
): SkeletonSection[] {
  const top = [...clusters].sort(
    (a, b) =>
      totalImportance(b) - totalImportance(a) ||
      b.sourceCount - a.sourceCount ||
      b.articles.length - a.articles.length,
  )
  const lead = top[0]
  const topStories = top.slice(0, 7)
  const watching = top.filter((c) => c.sourceCount === 1).slice(0, 5)
  const quick = top.slice(7, 15)

  const listMd = (items: BriefClusterArticle[]) =>
    items.map((a) => `- ${a.title}（${a.sourceName}）`).join('\n')

  const whyMd = (cluster: BriefCluster): string => {
    const rep =
      [...cluster.articles].sort(
        (a, b) => (b.importanceScore ?? 0) - (a.importanceScore ?? 0),
      )[0] ?? cluster.articles[0]
    if (!rep) return ''
    if (rep.importanceSignals === null) {
      return '  - Why: Awaiting analysis（未评分）'
    }
    const parts = rep.importanceSignals.factors
      .filter((f) => f.key !== 'base' && f.contribution > 0)
      .map((f) => `${FACTOR_LABEL_ZH[f.key] ?? f.key} ${f.detail}`)
    return [
      `  - Importance ${rep.importanceSignals.score}（置信度 ${rep.importanceSignals.confidence}）`,
      `  - Why: ${parts.length > 0 ? parts.join(' · ') : '基线'}`,
      `  - ${cluster.sourceCount} source${cluster.sourceCount === 1 ? '' : 's'}` +
        (rep.importanceSignals.aiAssessed ? ' · AI 已评估' : ' · Awaiting analysis'),
    ].join('\n')
  }

  const sections: SkeletonSection[] = []

  // LEAD 恒定输出：无聚簇时诚实占位（当日暂无事件），不省略结构
  sections.push({
    kind: 'LEAD',
    sectionOrder: 10,
    title: lead?.articles[0]?.title ?? 'No clustered event',
    bodyMarkdown: lead
      ? `${lead.sourceCount >= 2 ? `多源确认（${lead.sourceCount} sources）` : '单一来源（1 source · 尚未多源确认）'}：\n${listMd(lead.articles.slice(0, 5))}\n${whyMd(lead)}`
      : '（当日暂无聚簇信号）',
    articleRefs: lead?.articles.slice(0, 8).map((a) => a.id) ?? [],
    aiGenerated: false,
  })

  sections.push({
    kind: 'TOP_SIGNALS',
    sectionOrder: 20,
    title: 'Top Stories',
    bodyMarkdown:
      topStories.length > 0
        ? topStories
            .map(
              (c) =>
                `### ${c.articles[0]?.title ?? '—'}\n${whyMd(c)}\n${listMd(c.articles.slice(0, 3))}`,
            )
            .join('\n\n')
        : '- —',
    articleRefs: topStories.flatMap((c) => c.articles.slice(0, 3).map((a) => a.id)),
    aiGenerated: false,
  })

  sections.push({
    kind: 'INDUSTRY_IMPACT',
    sectionOrder: 30,
    title: 'Trends · 7d',
    bodyMarkdown:
      trends.length > 0
        ? trends
            .map(
              (t) =>
                `- ${t.label}：${t.count} 篇（${t.delta >= 0 ? '+' : ''}${t.delta} vs 前一周）`,
            )
            .join('\n')
        : '（趋势快照待计算——触发 TREND 任务）',
    articleRefs: [],
    aiGenerated: false,
  })

  sections.push({
    kind: 'DEVELOPER_IMPACT',
    sectionOrder: 40,
    title: 'Developer Impact',
    bodyMarkdown: '（编辑补充：开发者影响观点——人工撰写区）',
    articleRefs: [],
    aiGenerated: false,
  })

  sections.push({
    kind: 'FUTURE_WATCH',
    sectionOrder: 50,
    title: 'Watching',
    bodyMarkdown:
      watching.length > 0
        ? watching
            .map(
              (c) =>
                `- ${c.articles[0]?.title ?? '—'}（1 source，尚未多源确认 · ${
                  c.articles[0]?.importanceScore ?? '—'
                }）`,
            )
            .join('\n')
        : '（暂无单源高潜信号）',
    articleRefs: watching.flatMap((c) => c.articles.slice(0, 1).map((a) => a.id)),
    aiGenerated: false,
  })

  sections.push({
    kind: 'READING_LIST',
    sectionOrder: 60,
    title: 'Quick Reads',
    bodyMarkdown: quick.length > 0 ? listMd(quick.flatMap((c) => c.articles.slice(0, 1))) : '- —',
    articleRefs: quick.flatMap((c) => c.articles.slice(0, 1).map((a) => a.id)),
    aiGenerated: false,
  })

  return sections
}

function totalImportance(cluster: BriefCluster): number {
  return cluster.articles.reduce((sum, a) => sum + (a.importanceScore ?? 0), 0)
}

/** 拉取某日的聚簇（server 侧简报输入）。当日无内容时回退最近 48h 覆盖窗。 */
export async function loadClustersForDate(
  prisma: PrismaClient,
  date: Date,
): Promise<BriefCluster[]> {
  const start = new Date(date)
  start.setUTCHours(0, 0, 0, 0)
  const end = new Date(start.getTime() + 86_400_000)
  const dayWindow = {
    status: 'PUBLISHED' as const,
    publishedAt: { gte: start, lt: end },
    clusterKey: { not: null },
  }
  const countToday = await prisma.article.count({ where: dayWindow })
  // Phase 6.5.5：当日无内容（采集间隔/时区）时用最近 48h 覆盖窗，不产空简报
  const coverage =
    countToday > 0
      ? dayWindow
      : {
          status: 'PUBLISHED' as const,
          clusterKey: { not: null },
          publishedAt: { gte: new Date(end.getTime() - 2 * 86_400_000), lt: end },
        }
  const rows = await prisma.article.findMany({
    where: coverage,
    select: {
      id: true,
      title: true,
      url: true,
      importanceScore: true,
      summaryShort: true,
      publishedAt: true,
      signals: true,
      clusterKey: true,
      source: { select: { name: true, code: true } },
    },
    orderBy: { publishedAt: 'desc' },
    take: 300,
  })
  const clusters = new Map<string, BriefCluster>()
  for (const row of rows) {
    const key = row.clusterKey
    if (!key) continue
    let cluster = clusters.get(key)
    if (!cluster) {
      cluster = { clusterKey: key, articles: [], sourceCount: 0 }
      clusters.set(key, cluster)
    }
    cluster.articles.push({
      id: row.id,
      title: row.title,
      url: row.url,
      sourceName: row.source.name,
      importanceScore: row.importanceScore,
      summaryShort: row.summaryShort,
      publishedAt: row.publishedAt,
      importanceSignals:
        (row.signals as { importance?: BriefClusterArticle['importanceSignals'] } | null)
          ?.importance ?? null,
    })
  }
  for (const cluster of clusters.values()) {
    cluster.sourceCount = new Set(cluster.articles.map((a) => a.sourceName)).size
  }
  return [...clusters.values()].filter((c) => c.articles.length > 0)
}

/** 7 日 vs 前 7 日的分类趋势线（Phase 6.5.4：简报 TRENDS 段的真实数据源）。 */
export async function loadTrendLines(
  prisma: PrismaClient,
  now: Date = new Date(),
  limit = 6,
): Promise<TrendLine[]> {
  const day = 86_400_000
  const currentStart = new Date(now.getTime() - 7 * day)
  const prevStart = new Date(now.getTime() - 14 * day)
  const [current, previous] = await Promise.all([
    prisma.article.groupBy({
      by: ['categoryId'],
      where: { publishedAt: { gte: currentStart }, status: { not: 'REJECTED' } },
      _count: { _all: true },
    }),
    prisma.article.groupBy({
      by: ['categoryId'],
      where: { publishedAt: { gte: prevStart, lt: currentStart }, status: { not: 'REJECTED' } },
      _count: { _all: true },
    }),
  ])
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    select: { id: true, nameZh: true },
  })
  const nameById = new Map(categories.map((c) => [c.id, c.nameZh]))
  const prevCount = new Map(previous.map((r) => [r.categoryId, r._count._all]))
  return current
    .filter((r) => r.categoryId !== null)
    .map((r) => ({
      label: nameById.get(r.categoryId!) ?? `category#${r.categoryId}`,
      count: r._count._all,
      delta: r._count._all - (prevCount.get(r.categoryId) ?? 0),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}
