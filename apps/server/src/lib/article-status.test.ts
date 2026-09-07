import { describe, expect, it } from 'vitest'
import { nextArticleStatus } from './article-status'

describe('Article 状态机（DATABASE_DESIGN §4）', () => {
  it('只有 ENRICHED 可发布', () => {
    expect(nextArticleStatus('ENRICHED', 'PUBLISH')).toBe('PUBLISHED')
    expect(nextArticleStatus('INGESTED', 'PUBLISH')).toBeNull()
    expect(nextArticleStatus('PUBLISHED', 'PUBLISH')).toBeNull()
  })
  it('INGESTED / ENRICHED 可拒绝', () => {
    expect(nextArticleStatus('INGESTED', 'REJECT')).toBe('REJECTED')
    expect(nextArticleStatus('ENRICHED', 'REJECT')).toBe('REJECTED')
    expect(nextArticleStatus('REJECTED', 'REJECT')).toBeNull()
  })
  it('终态可归档', () => {
    expect(nextArticleStatus('PUBLISHED', 'ARCHIVE')).toBe('ARCHIVED')
    expect(nextArticleStatus('REJECTED', 'ARCHIVE')).toBe('ARCHIVED')
    expect(nextArticleStatus('INGESTED', 'ARCHIVE')).toBeNull()
  })
})
