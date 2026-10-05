/**
 * 确定性科技相关性分类器（W1-C2 · Wave 1 信任修复）。
 *
 * 背景：heuristic-v2 无「内容是否科技」维度——非科技内容（野生动物纪录片等）
 * 凭 T1 源 + 时效即可霸榜今日精选，证伪「不是新闻搬运」的产品承诺。
 *
 * 设计约束：
 * - 零 AI 调用（用户红线）：纯词表 + 正则，same inputs → same outputs；
 * - 词表命中优先级：非科技词 > 科技类目/科技词（错类目救不回离题内容）；
 * - science-research 为边界类目（科研前沿含真科技与科普/自然内容）——
 *   该类目必须由标题科技词背书才得满档，否则降为中档；
 * - promoLike（主办方活动宣传稿）独立于相关性，交由评分层固定减分。
 */

export type TechRelevanceMultiplier = 1 | 0.6 | 0.25

export interface ClassifyInput {
  title: string
  /** 文章类目 slug（Category.slug；null/未分类按边界处理） */
  categorySlug?: string | null
}

export interface ClassifyResult {
  techRelevance: TechRelevanceMultiplier
  promoLike: boolean
  /** 机器可读解释（供 reason/审计） */
  reason: string
}

/** 明确的非科技主题（命中即 ×0.25，类目无关——错类目救不回离题内容） */
const NONTECH_TITLE_KEYWORDS = [
  'wildlife',
  'documentary',
  'nature film',
  'film festival',
  'movie review',
  'box office',
  'trailer',
  'tv series',
  'celebrity',
  'gossip',
  'sports',
  'nba',
  'nfl',
  'soccer',
  'olympics',
  'recipe',
  'cookbook',
  'restaurant review',
  'travel guide',
  'horoscope',
  'crossword',
] as const

/** 科技标题词（边界类目/未知类目的满档背书；短词用词边界防误命中） */
const TECH_TITLE_KEYWORDS = [
  'ai',
  'a.i.',
  'artificial intelligence',
  'machine learning',
  'deep learning',
  'llm',
  'language model',
  'gpt',
  'agent',
  'inference',
  'gpu',
  'tpu',
  'chip',
  'chips',
  'semiconductor',
  'processor',
  'datacenter',
  'cloud',
  'kubernetes',
  'docker',
  'database',
  'sql',
  'api',
  'sdk',
  'framework',
  'compiler',
  'programming',
  'developer',
  'open source',
  'open-source',
  'github',
  'javascript',
  'typescript',
  'python',
  'rust',
  'golang',
  'java',
  'linux',
  'windows',
  'macos',
  'android',
  'ios',
  'web browser',
  'encryption',
  'cryptography',
  'cybersecurity',
  'vulnerability',
  'exploit',
  'ransomware',
  'malware',
  'phishing',
  'breach',
  'robot',
  'robotics',
  'drone',
  'autonomous driving',
  'quantum',
  'satellite',
  'spacecraft',
  'rocket',
  'orbit',
  'nasa',
  'biotech',
  'crispr',
  'gene therapy',
  'battery',
  'solar cell',
  'fusion',
  'telecom',
  '5g',
  '6g',
  'chiplet',
  'risc-v',
  'startup',
  'venture',
  'funding round',
  'series a',
  'series b',
  'ipo',
  'acquisition',
  'merger',
] as const

/** 主办方活动/自我宣传稿特征（保守词表——宁可漏判不可误伤正常报道） */
const PROMO_TITLE_PATTERNS: readonly RegExp[] = [
  /\bcall for speakers\b/i,
  /\bside event\b/i,
  /\bexhibit(?:or|ing)? (?:at|in)\b/i,
  /\bbooth #?\d+/i,
  /\btechcrunch disrupt\b/i,
  /\bearly[- ]bird (?:pricing|tickets|registration)\b/i,
  /\bregister (?:now|today)\b/i,
  /\bget your tickets\b/i,
  /\bjoin us (?:at|for)\b/i,
  /\brsvp\b/i,
]

/** 核心科技类目（seed Category.slug；science-research 除外=边界类） */
const TECH_CATEGORY_SLUGS = new Set([
  'ai',
  'models',
  'infra-chips',
  'security',
  'open-source',
  'dev-tools',
  'data',
  'robotics',
  'business',
])

const BORDERLINE_CATEGORY_SLUGS = new Set(['science-research'])

function compileWordMatcher(keywords: readonly string[]): RegExp[] {
  return keywords.map((keyword) => {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`\\b${escaped}\\b`, 'i')
  })
}

const NONTECH_MATCHERS = compileWordMatcher(NONTECH_TITLE_KEYWORDS)
const TECH_MATCHERS = compileWordMatcher(TECH_TITLE_KEYWORDS)

function firstMatch(title: string, matchers: readonly RegExp[]): string | null {
  for (const matcher of matchers) {
    if (matcher.test(title)) return matcher.source.replace(/\\b|\\/gi, '')
  }
  return null
}

export function classifyArticle(input: ClassifyInput): ClassifyResult {
  const title = input.title ?? ''
  const promoLike = PROMO_TITLE_PATTERNS.some((pattern) => pattern.test(title))

  const nontechHit = firstMatch(title, NONTECH_MATCHERS)
  if (nontechHit !== null) {
    return { techRelevance: 0.25, promoLike, reason: `off-topic:${nontechHit}` }
  }

  const categorySlug = input.categorySlug ?? null
  const categoryIsTech = categorySlug !== null && TECH_CATEGORY_SLUGS.has(categorySlug)
  const categoryIsBorderline = categorySlug === null || BORDERLINE_CATEGORY_SLUGS.has(categorySlug)

  if (categoryIsTech) {
    return { techRelevance: 1, promoLike, reason: `category:${categorySlug}` }
  }
  if (categoryIsBorderline) {
    const techHit = firstMatch(title, TECH_MATCHERS)
    if (techHit !== null) {
      return { techRelevance: 1, promoLike, reason: `borderline+tech:${techHit}` }
    }
    return { techRelevance: 0.6, promoLike, reason: 'borderline:no-tech-signal' }
  }
  // 未知类目（未来新增未登记者）：保守中档，待运营扩充白名单
  const techHit = firstMatch(title, TECH_MATCHERS)
  if (techHit !== null) {
    return { techRelevance: 1, promoLike, reason: `unknown-category+tech:${techHit}` }
  }
  return { techRelevance: 0.6, promoLike, reason: `unknown-category:${categorySlug ?? 'null'}` }
}
