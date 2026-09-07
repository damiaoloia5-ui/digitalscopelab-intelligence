import { describe, expect, it } from 'vitest'
import { decodeEntities, stripHtmlToText, truncateText } from './html'

describe('decodeEntities', () => {
  it('解码命名实体', () => {
    expect(decodeEntities('a &amp; b &lt;c&gt; &quot;d&quot;')).toBe('a & b <c> "d"')
  })
  it('解码数字与十六进制实体', () => {
    expect(decodeEntities('&#65;&#x42;')).toBe('AB')
  })
  it('未知实体保持原样', () => {
    expect(decodeEntities('&nosuchentity;')).toBe('&nosuchentity;')
  })
})

describe('stripHtmlToText', () => {
  it('去 script/style、保留文本、实体解码、空白归一', () => {
    const html = '<p>Hello <b>world</b></p><script>alert(1)</script><style>.a{}</style><p>line2</p>'
    expect(stripHtmlToText(html)).toBe('Hello world\nline2')
  })
  it('块级标签产生换行', () => {
    expect(stripHtmlToText('<div>a</div><div>b</div>')).toBe('a\nb')
  })
})

describe('truncateText', () => {
  it('超长截断加省略号，未超长原样返回', () => {
    expect(truncateText('abcdef', 3)).toBe('ab…')
    expect(truncateText('abc', 5)).toBe('abc')
  })
})
