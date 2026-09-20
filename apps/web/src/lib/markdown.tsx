import type { ReactNode } from 'react'

/**
 * 受限 Markdown 渲染：`###` 小节标题 / 段落 / 无序列表 / **bold** / [text](http(s)://…)。
 * 不支持原始 HTML（React 文本节点天然转义，无注入面）；链接仅 http(s)。
 * Phase 6.6.4 P0：Brief 正文使用 `### 标题`（composer TOP_SIGNALS），此前被当纯文本泄露。
 */
const INLINE_PATTERN = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*/g

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let lastIndex = 0
  let index = 0
  for (const match of text.matchAll(INLINE_PATTERN)) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index))
    const linkText = match[1]
    const linkHref = match[2]
    const boldText = match[3]
    if (linkText !== undefined && linkHref !== undefined) {
      nodes.push(
        <a
          key={`${keyPrefix}-l-${index}`}
          href={linkHref}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="text-accent hover:underline"
        >
          {linkText}
        </a>,
      )
    } else if (boldText !== undefined) {
      nodes.push(<strong key={`${keyPrefix}-b-${index}`}>{boldText}</strong>)
    }
    lastIndex = match.index + match[0].length
    index += 1
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex))
  return nodes
}

export function Markdown({ content }: { content: string }): ReactNode {
  const lines = content.split('\n')
  const blocks: ReactNode[] = []
  let bullets: string[] = []

  const flushBullets = (key: string) => {
    if (bullets.length === 0) return
    blocks.push(
      <ul key={key} className="my-2 list-disc space-y-1 pl-5 text-sm leading-7 text-text-secondary">
        {bullets.map((item, i) => (
          <li key={i}>{renderInline(item, `${key}-${i}`)}</li>
        ))}
      </ul>,
    )
    bullets = []
  }

  lines.forEach((line, i) => {
    const trimmed = line.trim()
    if (trimmed.startsWith('- ')) {
      bullets.push(trimmed.slice(2))
      return
    }
    flushBullets(`ul-${i}`)
    if (trimmed.startsWith('### ')) {
      // Brief 小节内条目标题（层级低于 section h2 → 使用 h4）
      blocks.push(
        <h4
          key={`h-${i}`}
          className="mt-4 mb-1 font-display text-sm font-semibold text-text-primary"
        >
          {renderInline(trimmed.slice(4), `h-${i}`)}
        </h4>,
      )
      return
    }
    if (trimmed.length > 0) {
      blocks.push(
        <p key={`p-${i}`} className="my-2 text-sm leading-7 text-text-secondary">
          {renderInline(trimmed, `p-${i}`)}
        </p>,
      )
    }
  })
  flushBullets('ul-end')
  return <div>{blocks}</div>
}
