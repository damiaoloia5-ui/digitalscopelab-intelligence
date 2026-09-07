import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseFeed } from './normalize'

const rssXml = readFileSync(new URL('./__fixtures__/rss.sample.xml', import.meta.url), 'utf8')
const atomXml = readFileSync(new URL('./__fixtures__/atom.sample.xml', import.meta.url), 'utf8')
const now = new Date('2026-09-07T12:00:00Z')

describe('parseFeed (RSS 2.0)', () => {
  it('解析全部条目并归一化字段', () => {
    const items = parseFeed(rssXml, now)
    expect(items).toHaveLength(3)

    const first = items[0]!
    expect(first.url).toBe('https://fixture.example.com/posts/compiler-design')
    expect(first.title).toBe('New compiler design beats & old approaches')
    expect(first.author).toBe('Jane Doe')
    expect(first.publishedAt.toISOString()).toBe('2026-09-07T08:00:00.000Z')
    expect(first.contentText).toContain('"fast" new compiler')
    expect(first.contentText).not.toContain('alert(1)')
    expect(first.topImageUrl).toBe('https://img.example.com/compiler.png')
  })

  it('缺 pubDate 的条目回退到抓取时间', () => {
    const items = parseFeed(rssXml, now)
    expect(items[2]!.publishedAt.getTime()).toBe(now.getTime())
  })

  it('标题超长被截断到 300 字符', () => {
    const long = `<?xml version="1.0"?><rss version="2.0"><channel><item><link>https://x.example/a</link><title>${'t'.repeat(400)}</title></item></channel></rss>`
    expect(parseFeed(long, now)[0]!.title.length).toBeLessThanOrEqual(300)
  })
})

describe('parseFeed (Atom)', () => {
  it('解析 Atom 条目（alternate 链接 / author / updated 回退）', () => {
    const items = parseFeed(atomXml, now)
    expect(items).toHaveLength(2)
    expect(items[0]!.url).toBe('https://fixture.example.com/posts/robotics')
    expect(items[0]!.author).toBe('Robot Lab')
    expect(items[1]!.publishedAt.toISOString()).toBe('2026-09-06T12:00:00.000Z')
    expect(items[1]!.contentText).toContain('Atom & content body')
  })
})

describe('parseFeed (非法输入)', () => {
  it('既非 RSS 也非 Atom 时抛错', () => {
    expect(() => parseFeed('<html><body>nope</body></html>', now)).toThrow()
  })
})
