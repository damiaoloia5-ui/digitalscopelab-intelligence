import { FetchGuardError, safeFetchText } from '../../lib/fetch-guard'
import { logger } from '../../lib/logger'
import { isNearDuplicateTitle, clusterKeyOf, urlHashOf } from './dedup'
import type { IngestRepository, SourceDue } from './ingest.repository'
import { parseFeed } from './normalize'

export interface FetchStats {
  sourcesDue: number
  sourcesFetched: number
  itemsSeen: number
  created: number
  duplicated: number
  nearDuplicated: number
  sourcesFailed: number
  /** 每日入库限流：当日额度用尽后被跳过的新条目数（次日自动恢复，条目仍留在源里） */
  throttled: number
  /** W1-C3 频道过滤：命中源级 skipCategories/skipTitlePatterns 而不入库的条目数 */
  filtered: number
}

export interface IngestServiceDeps {
  repo: IngestRepository
  /** 抓取函数可注入（测试用 fixtures；生产为 safeFetchText） */
  fetchXml: (url: string) => Promise<string>
  fetchOptions: { timeoutMs: number; maxBytes: number; userAgent: string }
  now?: () => Date
  /** 近似重复的回看窗口（小时） */
  nearDupWindowHours?: number
  /** 每日入库上限（2026-10-03 用户裁定：进水量匹配 AI 加工能力；0=不限） */
  dailyCreateLimit?: number
}

/**
 * FETCH 阶段：抓取 → 归一化 → 源级频道过滤（W1-C3）→ 去重（urlHash 精确 +
 * 标题 SimHash 近聚簇）→ 落库 INGESTED。dedup 严格先于任何 AI 调用
 * （所有者要求 #4：避免重复成本）。
 */

/** W1-C3：源级频道过滤——类目词（小写子串）或标题正则任一命中即跳过入库 */
function matchesSourceFilter(
  source: SourceDue,
  item: { title: string; categories: string[] },
): boolean {
  const skipCategories = source.skipCategories ?? []
  if (
    skipCategories.length > 0 &&
    item.categories.some((category) => {
      const lc = category.toLowerCase()
      return skipCategories.some((term) => lc.includes(term))
    })
  ) {
    return true
  }
  const matchers = source.skipTitleMatchers ?? []
  return matchers.some((matcher) => matcher.test(item.title))
}
export class IngestService {
  private readonly now: () => Date

  constructor(private readonly deps: IngestServiceDeps) {
    this.now = deps.now ?? (() => new Date())
  }

  async runFetch(): Promise<FetchStats> {
    const stats: FetchStats = {
      sourcesDue: 0,
      sourcesFetched: 0,
      itemsSeen: 0,
      created: 0,
      duplicated: 0,
      nearDuplicated: 0,
      sourcesFailed: 0,
      throttled: 0,
      filtered: 0,
    }

    // 每日入库限流：与 AI 预算同一日界（服务器本地零点），额度跨 FETCH 轮共享
    const dailyLimit = this.deps.dailyCreateLimit ?? 0
    const now = this.now()
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    let createdToday = dailyLimit > 0 ? await this.deps.repo.countCreatedSince(startOfDay) : 0

    const sources = await this.deps.repo.listDueSources(this.now())
    stats.sourcesDue = sources.length
    const recentTitles = await this.deps.repo.listRecentTitles(
      this.deps.nearDupWindowHours ?? 48,
      this.now(),
    )

    for (const source of sources) {
      try {
        const xml = await this.deps.fetchXml(source.feedUrl)
        const items = parseFeed(xml, this.now()).slice(0, source.maxItems)
        stats.sourcesFetched += 1
        stats.itemsSeen += items.length

        let failures = 0
        for (const item of items) {
          try {
            // W1-C3：源级频道过滤先于去重/AI/入库——被滤条目计入 stats.filtered
            // （不误报 duplicated，也不消耗每日额度）
            if (matchesSourceFilter(source, item)) {
              stats.filtered += 1
              continue
            }
            const urlHash = urlHashOf(item.url)
            const existingId = await this.deps.repo.findArticleIdByUrlHash(urlHash)
            if (existingId !== null) {
              stats.duplicated += 1
              continue
            }
            // 每日额度用尽：跳过入库（不误报失败；条目留在源里，次日额度恢复可再入）
            if (dailyLimit > 0 && createdToday >= dailyLimit) {
              stats.throttled += 1
              continue
            }
            // Phase 6.5.3：多源同事件**照常入库**并归入既有簇（原始 Article 永远保留；
            // Event/聚簇只是展示与判断层）。近重复判定沿用 Jaccard 阈值（dedup.ts）。
            const nearDup = recentTitles.find((r) => isNearDuplicateTitle(r.title, item.title))
            const clusterKey = nearDup?.clusterKey ?? clusterKeyOf(item.title)
            if (nearDup) {
              stats.nearDuplicated += 1
            }
            await this.deps.repo.createArticle({
              sourceId: source.id,
              url: item.url,
              urlHash,
              clusterKey,
              title: item.title,
              language: source.language,
              author: item.author,
              publishedAt: item.publishedAt,
              categoryId: source.defaultCategoryId,
              contentExtract: item.contentText,
              topImageUrl: item.topImageUrl,
            })
            recentTitles.push({ id: -1, title: item.title, clusterKey })
            stats.created += 1
            createdToday += 1
          } catch (err) {
            failures += 1
            logger.warn({ err, source: source.code, url: item.url }, 'ingest: item failed')
          }
        }
        await this.deps.repo.updateSourceFetchStatus(
          source.id,
          failures === 0 ? 'OK' : failures < items.length ? 'PARTIAL' : 'FAILED',
          this.now(),
          failures > 0 ? `${failures}/${items.length} 条条目入库失败` : undefined,
        )
      } catch (err) {
        stats.sourcesFailed += 1
        const code = err instanceof FetchGuardError ? err.code : 'ERROR'
        logger.warn({ err, source: source.code, code }, 'ingest: source failed')
        await this.deps.repo
          .updateSourceFetchStatus(
            source.id,
            'FAILED',
            this.now(),
            err instanceof Error ? `${code}: ${err.message}` : `source fetch failed (${code})`,
          )
          .catch(() => {})
      }
    }
    return stats
  }
}

/** 生产装配：守卫式抓取 */
export function createDefaultFetchXml(options: {
  timeoutMs: number
  maxBytes: number
  userAgent: string
}): (url: string) => Promise<string> {
  return (url) => safeFetchText(url, options)
}
