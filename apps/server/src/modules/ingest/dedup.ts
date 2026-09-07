import { sha256Hex, simhash64 } from '../../lib/hash'

const TRACKING_PARAM_PREFIXES = ['utm_', 'ref_', 'mc_', 'fbclid', 'gclid', 'igshid']
const NEAR_DUP_JACCARD = 0.66

/** 去重前 URL 归一：去 fragment、去跟踪参数、host 小写、排序剩余参数 */
export function normalizeUrlForDedup(rawUrl: string): string {
  const url = new URL(rawUrl)
  url.hash = ''
  url.hostname = url.hostname.toLowerCase()
  const sorted = [...url.searchParams.entries()]
    .filter(([key]) => !TRACKING_PARAM_PREFIXES.some((p) => key.toLowerCase().startsWith(p)))
    .sort(([a], [b]) => a.localeCompare(b))
  url.search = ''
  for (const [key, value] of sorted) url.searchParams.append(key, value)
  if (url.pathname.length > 1 && url.pathname.endsWith('/'))
    url.pathname = url.pathname.slice(0, -1)
  return url.toString()
}

export function urlHashOf(rawUrl: string): string {
  return sha256Hex(normalizeUrlForDedup(rawUrl))
}

/** 聚簇键：标题 simhash（16 位 hex，聚簇展示用） */
export function clusterKeyOf(title: string): string {
  return simhash64(title)
}

/** 标题特征集：拉丁词元（≥2 字符）+ CJK 单字与相邻二元（中英混排均可） */
export function titleTokenSet(title: string): Set<string> {
  const normalized = title.toLowerCase().replace(/\s+/g, ' ').trim()
  const tokens = new Set<string>()
  for (const word of normalized.split(/[^a-z0-9#._\u4e00-\u9fff]+/)) {
    if (word.length >= 2) tokens.add(word)
  }
  const cjkChars = [...normalized].filter((ch) => /[\u4e00-\u9fff]/.test(ch))
  for (const ch of cjkChars) tokens.add(ch)
  for (let i = 0; i + 1 < cjkChars.length; i++) tokens.add(cjkChars[i]! + cjkChars[i + 1]!)
  return tokens
}

/**
 * 近重复判定：短标题上 SimHash 汉明距离噪声大（一个词的变化即可翻转大量位），
 * 因此 M1 用词元 Jaccard 相似度做成员判定；clusterKey 仍为 simhash（聚簇展示用）。
 */
export function isNearDuplicateTitle(a: string, b: string): boolean {
  const sa = titleTokenSet(a)
  const sb = titleTokenSet(b)
  if (sa.size === 0 || sb.size === 0) return false
  let intersection = 0
  for (const token of sa) if (sb.has(token)) intersection += 1
  const union = sa.size + sb.size - intersection
  return intersection / union >= NEAR_DUP_JACCARD
}

/** 导出供测试校准阈值 */
export const NEAR_DUP_THRESHOLD = NEAR_DUP_JACCARD
