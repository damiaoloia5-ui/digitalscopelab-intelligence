import type { PrismaClient } from '@dsl-intelligence/database'

export interface BriefClusterArticle {
  id: number
  title: string
  url: string
  sourceName: string
  importanceScore: number | null
  summaryShort: string | null
}

export interface BriefCluster {
  clusterKey: string
  articles: BriefClusterArticle[]
  sourceCount: number
}

export interface SkeletonSection {
  kind: 'LEAD' | 'TOP_SIGNALS' | 'INDUSTRY_IMPACT' | 'DEVELOPER_IMPACT' | 'FUTURE_WATCH'
  sectionOrder: number
  title: string
  bodyMarkdown: string
  articleRefs: number[]
  aiGenerated: boolean
}

/**
 * 无 AI 模式的简报骨架（诚实路径）：正文只含真实文章列表与来源，
 * 不生成任何 AI 文案；编辑经 Admin 补充人工观点（HumanInsight）后发布。
 */
export function composeSkeletonSections(clusters: BriefCluster[]): SkeletonSection[] {
  const top = [...clusters].sort(
    (a, b) =>
      totalImportance(b) - totalImportance(a) ||
      b.sourceCount - a.sourceCount ||
      b.articles.length - a.articles.length,
  )
  const lead = top[0]
  const rest = top.slice(1, 6)

  const listMd = (items: BriefClusterArticle[]) =>
    items.map((a) => `- ${a.title}（${a.sourceName}）`).join('\n')

  const sections: SkeletonSection[] = []

  // LEAD 恒定输出：无聚簇时诚实占位（当日暂无事件），不省略结构
  sections.push({
    kind: 'LEAD',
    sectionOrder: 10,
    title: lead?.articles[0]?.title ?? 'No clustered event',
    bodyMarkdown: lead
      ? `多源确认（${lead.sourceCount} sources）：\n${listMd(lead.articles.slice(0, 5))}`
      : '（当日暂无聚簇信号）',
    articleRefs: lead?.articles.slice(0, 8).map((a) => a.id) ?? [],
    aiGenerated: false,
  })

  sections.push({
    kind: 'TOP_SIGNALS',
    sectionOrder: 20,
    title: 'Top Signals',
    bodyMarkdown: rest.length > 0 ? listMd(rest.flatMap((c) => c.articles.slice(0, 2))) : '- —',
    articleRefs: rest.flatMap((c) => c.articles.slice(0, 3).map((a) => a.id)),
    aiGenerated: false,
  })

  sections.push({
    kind: 'INDUSTRY_IMPACT',
    sectionOrder: 30,
    title: 'Industry Impact',
    bodyMarkdown: '（编辑补充：行业影响观点——人工撰写区）',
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
    title: 'Future Watch',
    bodyMarkdown: '（编辑补充：后续观察点——人工撰写区）',
    articleRefs: [],
    aiGenerated: false,
  })

  return sections
}

function totalImportance(cluster: BriefCluster): number {
  return cluster.articles.reduce((sum, a) => sum + (a.importanceScore ?? 0), 0)
}

/** 拉取某日的聚簇（server 侧简报输入）。 */
export async function loadClustersForDate(
  prisma: PrismaClient,
  date: Date,
): Promise<BriefCluster[]> {
  const start = new Date(date)
  start.setUTCHours(0, 0, 0, 0)
  const end = new Date(start.getTime() + 86_400_000)
  const rows = await prisma.article.findMany({
    where: { status: 'PUBLISHED', publishedAt: { gte: start, lt: end }, clusterKey: { not: null } },
    select: {
      id: true,
      title: true,
      url: true,
      importanceScore: true,
      summaryShort: true,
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
    })
  }
  for (const cluster of clusters.values()) {
    cluster.sourceCount = new Set(cluster.articles.map((a) => a.sourceName)).size
  }
  return [...clusters.values()].filter((c) => c.articles.length > 0)
}
