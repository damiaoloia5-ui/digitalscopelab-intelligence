/**
 * 本地评审（LOCAL REVIEW）生态 URL 重写（与 main 仓 eco-local 同一约定）。
 *
 * 仅当页面运行在 localhost 时，把已知生态生产域名映射到本地评审端口
 * （QA 拓扑；变更须同步 open-local-review.ps1）；生产域名访问时原样返回。
 * 纯函数、无副作用——不在请求路径上存储任何数据。
 */

export const LOCAL_ECO_PORTS = {
  main: 3500,
  blog: 3400,
  diagramLanding: 3600,
  diagramEditor: 3601,
  intelligence: 3300,
  tools: 5176,
  open: 5177,
  /** yanxi 本地评审 = docker staging 栈 nginx（宿主 80 口） */
  yanxi: 80,
  admin: 5180,
  api: 3010,
} as const

const HOST_MAP: Readonly<Record<string, { port: number; editorSplit?: boolean }>> = {
  'digitalscopelab.com': { port: LOCAL_ECO_PORTS.main },
  'www.digitalscopelab.com': { port: LOCAL_ECO_PORTS.main },
  'blog.digitalscopelab.com': { port: LOCAL_ECO_PORTS.blog },
  'diagram.digitalscopelab.com': {
    port: LOCAL_ECO_PORTS.diagramLanding,
    editorSplit: true,
  },
  'intelligence.digitalscopelab.com': { port: LOCAL_ECO_PORTS.intelligence },
  'tools.digitalscopelab.com': { port: LOCAL_ECO_PORTS.tools },
  'open.digitalscopelab.com': { port: LOCAL_ECO_PORTS.open },
  'yanxi.digitalscopelab.com': { port: LOCAL_ECO_PORTS.yanxi },
  'admin.digitalscopelab.com': { port: LOCAL_ECO_PORTS.admin },
  'api.digitalscopelab.com': { port: LOCAL_ECO_PORTS.api },
}

export function isLocalHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
}

export function toLocalEcoUrl(url: string, hostname: string): string {
  if (!isLocalHostname(hostname)) return url
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return url
  }
  const mapping = HOST_MAP[parsed.hostname]
  if (mapping === undefined) return url
  const port =
    mapping.editorSplit === true && parsed.pathname.startsWith('/editor')
      ? LOCAL_ECO_PORTS.diagramEditor
      : mapping.port
  // 本地评审地址 = localhost + 评审端口（保留原 hostname 会 DNS 到生产 IP）
  const origin = `http://localhost:${port}`
  if (parsed.pathname === '/' && parsed.search === '' && parsed.hash === '') return origin
  return `${origin}${parsed.pathname}${parsed.search}${parsed.hash}`
}
