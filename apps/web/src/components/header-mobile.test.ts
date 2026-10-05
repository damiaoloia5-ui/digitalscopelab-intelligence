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

describe('SiteHeader 移动端导航（W1-C4）', () => {
  const mobileSource = readFileSync(join(__dirname, 'mobile-nav.tsx'), 'utf8')

  it('header 渲染移动导航组件（六个目的地不再在 <md 消失）', () => {
    expect(source).toContain('SiteMobileNav')
    expect(mobileSource).toContain('md:hidden')
  })

  it('导航目的地单源数组：桌面 nav 与移动抽屉同源', () => {
    expect(source).toContain('navLinks.map')
    expect(source).toMatch(/links=\{navLinks\}/)
  })

  it('mobile-nav 为客户端组件，触发钮 aria-expanded/aria-controls 齐备', () => {
    expect(mobileSource).toContain("'use client'")
    expect(mobileSource).toContain('aria-expanded={open}')
    expect(mobileSource).toContain('aria-controls="mobile-nav"')
  })

  it('抽屉键盘契约：Escape 关闭 + Tab 焦点圈首末回绕', () => {
    expect(mobileSource).toContain("event.key === 'Escape'")
    expect(mobileSource).toMatch(/event\.key !== 'Tab'/)
    expect(mobileSource).toMatch(/first\.focus\(\)/)
    expect(mobileSource).toMatch(/last\.focus\(\)/)
  })

  it('打开时 body 滚动锁 + 卸载/关闭恢复；链接点击即关', () => {
    expect(mobileSource).toMatch(/document\.body\.style\.overflow = 'hidden'/)
    expect(mobileSource).toMatch(/onClick=\{close\}/)
  })

  it('触控目标 ≥44px（触发钮与关闭钮 h-11 w-11）', () => {
    expect(mobileSource).toContain('h-11 w-11')
  })
})
