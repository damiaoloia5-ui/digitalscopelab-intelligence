'use client'

import { useSyncExternalStore } from 'react'

import { toLocalEcoUrl } from '@/lib/eco-urls'

const emptySubscribe = () => () => {}

/**
 * 生态互链（客户端组件）：SSR/SSG 输出生产登记值（生产行为零变化）；
 * 挂载后若页面运行在 localhost，则把已知生态域名重写为本地评审端口——
 * 本地手测跨产品跳转无需部署。与 theme-toggle 同一 useSyncExternalStore
 * 挂载模式：无水合差异、无 effect 内 setState。
 */
export function EcoLinks({
  links,
  className,
  liClassName,
}: {
  links: ReadonlyArray<{ label: string; href: string }>
  className?: string
  liClassName?: string
}) {
  // hostname 在页面生命周期内不变：服务端快照 ''（不重写），客户端快照真实值
  const hostname = useSyncExternalStore(
    emptySubscribe,
    () => window.location.hostname,
    () => '',
  )

  return (
    <ul className={className}>
      {links.map((link) => (
        <li key={link.href} className={liClassName}>
          {/* W1.1/Task A4：生态内跨域跳转统一新标签（保留用户上下文） */}
          <a
            className="hover:text-text-secondary"
            href={toLocalEcoUrl(link.href, hostname)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {link.label}
          </a>
        </li>
      ))}
    </ul>
  )
}
