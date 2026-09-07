/**
 * 出站抓取守卫（SSRF 防护，TECHNICAL_ARCHITECTURE §5/§8 + Mimosa 约束）：
 * - 仅 http/https，仅 80/443 端口
 * - 请求前解析 host：拒绝 localhost/环回/私有/保留/链路本地地址（v4+v6）
 * - 重定向手动跟随（≤3 跳，每一跳重新过全部校验）
 * - 超时 + 响应体大小上限
 * 域名解析与 fetch 均可注入，便于单测（fixtures 模式无需真实网络）。
 */
import { lookup } from 'node:dns/promises'

export class FetchGuardError extends Error {
  constructor(
    message: string,
    readonly code:
      | 'BAD_PROTOCOL'
      | 'BAD_PORT'
      | 'BAD_HOST'
      | 'PRIVATE_ADDRESS'
      | 'TOO_MANY_REDIRECTS'
      | 'BODY_TOO_LARGE'
      | 'TIMEOUT'
      | 'HTTP_ERROR',
  ) {
    super(message)
    this.name = 'FetchGuardError'
  }
}

export interface SafeFetchOptions {
  timeoutMs: number
  maxBytes: number
  userAgent: string
}

export interface SafeFetchDeps {
  resolveHost?: (hostname: string) => Promise<string[]>
  fetchImpl?: typeof fetch
}

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal']

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10))
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return true
  const [a, b] = parts as [number, number, number, number]
  if (a === 0 || a === 10 || a === 127) return true // 本网络/私有/环回
  if (a === 169 && b === 254) return true // 链路本地
  if (a === 172 && b >= 16 && b <= 31) return true // 私有
  if (a === 192 && b === 168) return true // 私有
  if (a === 100 && b >= 64 && b <= 127) return true // CGNAT
  if (a === 198 && (b === 18 || b === 19)) return true // benchmark
  if (a >= 224) return true // 组播/保留/广播
  return false
}

function isPrivateIPv6(ip: string): boolean {
  const lower = ip.toLowerCase()
  if (lower === '::' || lower === '::1') return true
  if (
    lower.startsWith('fe8') ||
    lower.startsWith('fe9') ||
    lower.startsWith('fea') ||
    lower.startsWith('feb')
  )
    return true // 链路本地 fe80::/10
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true // unique local fc00::/7
  if (lower.startsWith('ff')) return true // 组播
  if (lower.startsWith('2001:db8')) return true // 文档保留
  // IPv4-mapped ::ffff:a.b.c.d
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mapped) return isPrivateIPv4(mapped[1]!)
  return false
}

export function isPrivateAddress(address: string): boolean {
  if (address.includes(':') && !/^\d+\.\d+\.\d+\.\d+$/.test(address)) return isPrivateIPv6(address)
  return isPrivateIPv4(address)
}

async function assertPublicHost(rawUrl: URL, deps: SafeFetchDeps): Promise<void> {
  const hostname = rawUrl.hostname.replace(/^\[|\]$/g, '')
  if (hostname === 'localhost' || BLOCKED_HOST_SUFFIXES.some((s) => hostname.endsWith(s))) {
    throw new FetchGuardError(`blocked host: ${hostname}`, 'BAD_HOST')
  }
  // IP 字面量直接判定；域名走 DNS 解析后逐地址判定
  if (/^\d+\.\d+\.\d+\.\d+$/.test(hostname)) {
    if (isPrivateAddress(hostname))
      throw new FetchGuardError(`private ip: ${hostname}`, 'PRIVATE_ADDRESS')
    return
  }
  if (hostname.includes(':')) {
    if (isPrivateAddress(hostname))
      throw new FetchGuardError(`private ip: ${hostname}`, 'PRIVATE_ADDRESS')
    return
  }
  const resolve =
    deps.resolveHost ??
    ((h: string) => lookup(h, { all: true }).then((rs) => rs.map((r) => r.address)))
  const addresses = await resolve(hostname)
  if (addresses.length === 0)
    throw new FetchGuardError(`unresolvable host: ${hostname}`, 'BAD_HOST')
  for (const addr of addresses) {
    if (isPrivateAddress(addr))
      throw new FetchGuardError(`private address for ${hostname}: ${addr}`, 'PRIVATE_ADDRESS')
  }
}

function assertUrlShape(url: string): URL {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new FetchGuardError(`invalid url: ${url}`, 'BAD_PROTOCOL')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new FetchGuardError(`protocol not allowed: ${parsed.protocol}`, 'BAD_PROTOCOL')
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new FetchGuardError(`port not allowed: ${parsed.port}`, 'BAD_PORT')
  }
  return parsed
}

async function readBodyWithCap(
  res: Response,
  maxBytes: number,
  signal: AbortSignal,
): Promise<string> {
  if (!res.body) return res.text()
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) {
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => {})
        throw new FetchGuardError(`body exceeds ${maxBytes} bytes`, 'BODY_TOO_LARGE')
      }
      chunks.push(value)
    }
    if (signal.aborted) throw new FetchGuardError('timeout', 'TIMEOUT')
  }
  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder('utf-8').decode(merged)
}

/** 抓取文本（RSS/Atom 等小体量资源）。任何拒绝都会抛 FetchGuardError。 */
export async function safeFetchText(
  url: string,
  options: SafeFetchOptions,
  deps: SafeFetchDeps = {},
): Promise<string> {
  const doFetch = deps.fetchImpl ?? fetch
  let currentUrl = assertUrlShape(url)

  for (let hop = 0; hop <= 3; hop++) {
    await assertPublicHost(currentUrl, deps)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), options.timeoutMs)
    let res: Response
    try {
      res = await doFetch(currentUrl.toString(), {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'user-agent': options.userAgent,
          accept:
            'application/rss+xml, application/atom+xml, application/xml, text/xml, application/json;q=0.9, */*;q=0.8',
        },
      })
    } catch (err) {
      if (controller.signal.aborted)
        throw new FetchGuardError(`timeout after ${options.timeoutMs}ms`, 'TIMEOUT')
      throw err
    } finally {
      clearTimeout(timer)
    }

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const location = res.headers.get('location')
      if (!location) throw new FetchGuardError('redirect without location', 'HTTP_ERROR')
      if (hop === 3) throw new FetchGuardError('too many redirects', 'TOO_MANY_REDIRECTS')
      currentUrl = assertUrlShape(new URL(location, currentUrl).toString())
      continue
    }

    if (!res.ok)
      throw new FetchGuardError(`http ${res.status} for ${currentUrl.toString()}`, 'HTTP_ERROR')
    return await readBodyWithCap(res, options.maxBytes, controller.signal)
  }
  throw new FetchGuardError('too many redirects', 'TOO_MANY_REDIRECTS')
}
