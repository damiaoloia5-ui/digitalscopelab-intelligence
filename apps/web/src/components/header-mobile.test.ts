import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const __dirname = dirname(fileURLToPath(import.meta.url))

/**
 * Round-2 §22/§33：移动端搜索入口契约。
 * - 搜索/语言链接保持单行（whitespace-nowrap），320px 不再竖排换行；
 * - 窄屏下文字隐藏、仅图标，但 aria-label 保留完整无障碍名称。
 */
const source = readFileSync(join(__dirname, 'site-header.tsx'), 'utf8')

describe('SiteHeader 移动端搜索（§22）', () => {
  it('search link keeps an aria-label and single-line nowrap', () => {
    expect(source).toContain('aria-label={dict.nav.search}')
    expect(source).toContain('whitespace-nowrap')
  })

  it('search text hides on narrow screens but stays visible from sm up', () => {
    expect(source).toMatch(/hidden sm:inline.*dict\.nav\.search/s)
  })

  it('brand truncates instead of wrapping at 320px', () => {
    expect(source).toContain('min-w-0')
    expect(source).toContain('truncate')
  })
})
