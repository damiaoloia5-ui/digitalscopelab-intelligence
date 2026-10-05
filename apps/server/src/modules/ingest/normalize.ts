import { XMLParser } from 'fast-xml-parser'
import { decodeEntities, stripHtmlToText } from '../../lib/html'

export interface NormalizedItem {
  url: string
  title: string
  publishedAt: Date
  author: string | null
  contentText: string
  topImageUrl: string | null
  /** RSS <category> / Atom <category term> 归一化（小写；W1-C3 频道过滤用） */
  categories: string[]
}

interface RssItemRaw {
  title?: string | number
  link?: string | number
  guid?: string | { '#text'?: string | number }
  pubDate?: string | number
  'dc:creator'?: string | number
  'content:encoded'?: string | number
  description?: string | number
  enclosure?: { '@_url'?: string }
  category?: string | number | Array<string | number>
}

interface AtomEntryRaw {
  title?: string | number
  link?:
    | Array<{ '@_rel'?: string; '@_type'?: string; '@_href'?: string }>
    | { '@_rel'?: string; '@_type'?: string; '@_href'?: string }
  published?: string | number
  updated?: string | number
  author?: { name?: string | number } | Array<{ name?: string | number }>
  content?: string | { '#text'?: string | number }
  summary?: string | number
  category?: Array<{ '@_term'?: string | number }> | { '@_term'?: string | number }
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
  processEntities: true,
})

function asText(value: string | number | undefined): string | null {
  if (value === undefined) return null
  const text = String(value).trim()
  return text.length > 0 ? text : null
}

function atomLinkHref(link: AtomEntryRaw['link']): string | null {
  if (!link) return null
  const links = Array.isArray(link) ? link : [link]
  const alternate = links.find((l) => !l['@_rel'] || l['@_rel'] === 'alternate')
  return alternate?.['@_href'] ?? links[0]?.['@_href'] ?? null
}

function firstImage(html: string): string | null {
  const match = html.match(/<img[^>]+src=["']([^"']+)["']/i)
  return match?.[1] ?? null
}

function pickContent(item: RssItemRaw): string {
  return asText(item['content:encoded']) ?? asText(item.description) ?? ''
}

/** 频道类目归一化：RSS <category> / Atom <category term> → 小写去重（上限 8 个） */
function asCategories(raw: RssItemRaw['category'] | AtomEntryRaw['category']): string[] {
  if (raw === undefined) return []
  const list = Array.isArray(raw) ? raw : [raw]
  const terms = list
    .map((entry) => {
      if (typeof entry === 'object' && entry !== null) {
        return asText((entry as { '@_term'?: string | number })['@_term'])
      }
      return asText(entry as string | number | undefined)
    })
    .filter((term): term is string => term !== null)
    .map((term) => term.toLowerCase().slice(0, 64))
  return [...new Set(terms)].slice(0, 8)
}

/** RSS 2.0 / Atom → 归一化条目。解析失败抛错（由 job 记 FAILED）。 */
export function parseFeed(xml: string, now = new Date()): NormalizedItem[] {
  const doc = parser.parse(xml) as Record<string, unknown>
  const rssItems = (doc['rss'] as { channel?: { item?: RssItemRaw | RssItemRaw[] } } | undefined)
    ?.channel?.item
  const atomEntries = (doc['feed'] as { entry?: AtomEntryRaw | AtomEntryRaw[] } | undefined)?.entry

  if (rssItems) {
    const items = Array.isArray(rssItems) ? rssItems : [rssItems]
    return items.flatMap((item) => {
      const url =
        asText(item.link) ??
        asText(item.guid && typeof item.guid === 'object' ? item.guid['#text'] : item.guid)
      const title = asText(item.title)
      if (!url || !title) return []
      const contentHtml = pickContent(item)
      const published = asText(item.pubDate)
      return [
        {
          url,
          title: decodeEntities(title).slice(0, 300),
          publishedAt: published ? safeDate(published, now) : now,
          author: asText(item['dc:creator']),
          contentText: stripHtmlToText(contentHtml).slice(0, 20_000),
          topImageUrl: item.enclosure?.['@_url']?.startsWith('http')
            ? item.enclosure['@_url']
            : firstImage(contentHtml),
          categories: asCategories(item.category),
        },
      ]
    })
  }

  if (atomEntries) {
    const entries = Array.isArray(atomEntries) ? atomEntries : [atomEntries]
    return entries.flatMap((entry) => {
      const href = atomLinkHref(entry.link)
      const title = asText(entry.title)
      if (!href || !title) return []
      const content = entry.content
      const contentText = typeof content === 'string' ? content : (asText(content?.['#text']) ?? '')
      const published = asText(entry.published) ?? asText(entry.updated)
      const authors = Array.isArray(entry.author) ? entry.author[0] : entry.author
      return [
        {
          url: href,
          title: decodeEntities(title).slice(0, 300),
          publishedAt: published ? safeDate(published, now) : now,
          author: asText(authors?.name),
          contentText: stripHtmlToText(contentText).slice(0, 20_000),
          topImageUrl: firstImage(contentText),
          categories: asCategories(entry.category),
        },
      ]
    })
  }

  throw new Error('feed is neither RSS 2.0 nor Atom')
}

function safeDate(value: string, fallback: Date): Date {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? fallback : parsed
}
