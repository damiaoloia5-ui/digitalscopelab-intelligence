import { describe, expect, it } from 'vitest'

import { isLocalHostname, toLocalEcoUrl, LOCAL_ECO_PORTS } from './eco-urls'

describe('eco-urls（本地评审生态 URL 重写）', () => {
  it('localhost 页面：生态生产域名映射到本地评审端口', () => {
    expect(toLocalEcoUrl('https://digitalscopelab.com', 'localhost')).toBe(
      `http://localhost:${LOCAL_ECO_PORTS.main}`,
    )
    expect(toLocalEcoUrl('https://blog.digitalscopelab.com', 'localhost')).toBe(
      `http://localhost:${LOCAL_ECO_PORTS.blog}`,
    )
  })

  it('diagram /editor/* 分流到 3601；其余到 3600', () => {
    expect(
      toLocalEcoUrl('https://diagram.digitalscopelab.com/editor/diagram/dfd', 'localhost'),
    ).toBe(`http://localhost:${LOCAL_ECO_PORTS.diagramEditor}/editor/diagram/dfd`)
    expect(toLocalEcoUrl('https://diagram.digitalscopelab.com/', 'localhost')).toBe(
      `http://localhost:${LOCAL_ECO_PORTS.diagramLanding}`,
    )
  })

  it('非 localhost 页面与非生态域名原样返回', () => {
    const url = 'https://blog.digitalscopelab.com/devlogs/x'
    expect(toLocalEcoUrl(url, 'digitalscopelab.com')).toBe(url)
    expect(toLocalEcoUrl('https://example.com', 'localhost')).toBe('https://example.com')
  })

  it('isLocalHostname 识别 localhost 族', () => {
    expect(isLocalHostname('localhost')).toBe(true)
    expect(isLocalHostname('127.0.0.1')).toBe(true)
    expect(isLocalHostname('[::1]')).toBe(true)
    expect(isLocalHostname('intelligence.digitalscopelab.com')).toBe(false)
  })
})
