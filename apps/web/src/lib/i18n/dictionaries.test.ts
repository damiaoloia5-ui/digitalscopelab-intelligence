import { describe, expect, it } from 'vitest'
import { dictionaries } from './dictionaries'
import { DEFAULT_LOCALE, LOCALES, isLocale } from './locales'
import { localePath } from './routing'

function flatKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === 'object'
      ? flatKeys(value as Record<string, unknown>, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  )
}

describe('i18n', () => {
  it('zh-CN 与 en-US 词典键结构完全一致（语言政策：双语完整对应）', () => {
    expect(flatKeys(dictionaries['en-US'])).toEqual(flatKeys(dictionaries['zh-CN']))
  })

  it('词典覆盖全部 locale 且无多余', () => {
    expect(Object.keys(dictionaries).sort()).toEqual([...LOCALES].sort())
  })

  it('isLocale 判定正确', () => {
    expect(isLocale('zh-CN')).toBe(true)
    expect(isLocale('fr')).toBe(false)
  })

  it('localePath：默认 locale 无前缀，en 挂 /en', () => {
    expect(localePath(DEFAULT_LOCALE)).toBe('/')
    expect(localePath(DEFAULT_LOCALE, '/articles')).toBe('/articles')
    expect(localePath('en-US')).toBe('/en')
    expect(localePath('en-US', '/articles')).toBe('/en/articles')
  })
})

describe('用户层文案契约（W1-C5）', () => {
  it('工程状态词不出现在用户面词典值', () => {
    const zh = JSON.stringify(dictionaries['zh-CN'])
    const en = JSON.stringify(dictionaries['en-US'])
    expect(zh).not.toContain('校准中')
    expect(zh).not.toContain('按批次')
    expect(zh).not.toContain('管理面见')
    expect(en).not.toContain('CALIBRATION MODE')
    expect(en).not.toContain('batch-updated')
    expect(en).not.toContain('Managed via DigitalScope Admin')
  })

  it('tierShort 三档人话标签齐备（zh/en 成对）', () => {
    expect(dictionaries['zh-CN'].signals.tierShort).toEqual({
      T1: '权威源',
      T2: '专业源',
      T3: '观察源',
    })
    expect(Object.keys(dictionaries['en-US'].signals.tierShort)).toEqual(['T1', 'T2', 'T3'])
  })
})
