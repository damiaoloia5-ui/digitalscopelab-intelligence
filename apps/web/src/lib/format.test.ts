import { describe, expect, it } from 'vitest'
import { formatCount, formatDateTime, formatRelative } from './format'

describe('format utils', () => {
  it('formatDateTime 输出 UTC 紧凑格式', () => {
    const date = new Date('2026-09-07T08:30:00Z')
    expect(formatDateTime(date, 'zh-CN')).toMatch(/2026.*09.*07/)
  })

  it('formatRelative 分钟/小时/天', () => {
    const now = new Date('2026-09-07T12:00:00Z')
    expect(formatRelative(new Date('2026-09-07T11:30:00Z'), 'en-US', now)).toMatch(/30/)
    expect(formatRelative(new Date('2026-09-07T09:00:00Z'), 'en-US', now)).toMatch(/3/)
    expect(formatRelative(new Date('2026-09-05T12:00:00Z'), 'en-US', now)).toMatch(/2/)
  })

  it('formatCount 本地化数字', () => {
    expect(formatCount(12345, 'zh-CN')).toBe('12,345')
  })
})
