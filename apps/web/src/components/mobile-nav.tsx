'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * W1-C4：移动端导航抽屉（<md 档汉堡触发）。
 * 交互语义对齐 main 仓 MobileDrawer.vue：overlay 点击关闭、Escape 关闭、
 * Tab 焦点圈首末回绕、打开时 body 滚动锁、链接点击即关。
 * 触发钮 44×44（触控标准）；关闭后焦点返还触发钮。
 */

export interface MobileNavLink {
  href: string
  label: string
}

export interface SiteMobileNavProps {
  links: MobileNavLink[]
  searchHref: string
  searchLabel: string
  languageHref: string
  languageCode: string
  languageLabel: string
  menuLabel: string
  closeLabel: string
}

export function SiteMobileNav(props: SiteMobileNavProps) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const close = useCallback(() => {
    setOpen(false)
    triggerRef.current?.focus()
  }, [])

  // body 滚动锁（打开时）；卸载恢复——对齐 main MobileDrawer 的 watch(open) 语义
  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  // 面板挂载后聚焦首个链接（键盘用户不被留在触发钮上）
  useEffect(() => {
    if (!open) return
    const first = panelRef.current?.querySelector<HTMLElement>('a[href], button')
    first?.focus()
  }, [open])

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
      return
    }
    if (event.key !== 'Tab' || panelRef.current === null) return
    // 焦点圈：shift+首 → 末；末 → 首（对齐 main MobileDrawer onKeydown）
    const focusables = Array.from(
      panelRef.current.querySelectorAll<HTMLElement>('a[href], button'),
    ).filter((el) => el.offsetParent !== null)
    if (focusables.length === 0) return
    const first = focusables[0]!
    const last = focusables[focusables.length - 1]!
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <div className="md:hidden">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={props.menuLabel}
        onClick={() => setOpen((value) => !value)}
        className="flex h-11 w-11 items-center justify-center rounded border border-line text-text-secondary hover:border-accent/50 hover:text-text-primary"
      >
        <span aria-hidden className="flex flex-col gap-[5px]">
          <span className="block h-px w-5 bg-current" />
          <span className="block h-px w-5 bg-current" />
          <span className="block h-px w-5 bg-current" />
        </span>
      </button>

      {open ? (
        <div className="fixed inset-0 z-50" role="presentation">
          <div className="absolute inset-0 bg-black/60" onClick={close} aria-hidden />
          <div
            id="mobile-nav"
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={props.menuLabel}
            onKeyDown={onKeyDown}
            className="absolute inset-y-0 right-0 flex w-[min(320px,85vw)] flex-col gap-1 overflow-y-auto border-l border-line bg-bg-raised p-4"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="font-display text-sm font-semibold tracking-wide">
                {props.menuLabel}
              </span>
              <button
                type="button"
                onClick={close}
                aria-label={props.closeLabel}
                className="flex h-11 w-11 items-center justify-center rounded border border-line text-text-secondary hover:border-accent/50 hover:text-text-primary"
              >
                <span aria-hidden>×</span>
              </button>
            </div>
            {props.links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={close}
                className="rounded px-3 py-3 text-sm text-text-secondary hover:bg-bg-overlay hover:text-text-primary"
              >
                {link.label}
              </a>
            ))}
            <div className="mt-3 flex items-center gap-2 border-t border-line pt-4">
              <a
                href={props.searchHref}
                onClick={close}
                aria-label={props.searchLabel}
                className="flex h-11 min-w-11 items-center justify-center rounded border border-line px-3 font-mono text-xs text-text-secondary hover:border-accent/50 hover:text-text-primary"
              >
                ⌕ {props.searchLabel}
              </a>
              <a
                href={props.languageHref}
                onClick={close}
                aria-label={props.languageLabel}
                className="flex h-11 min-w-11 items-center justify-center rounded border border-line px-3 font-mono text-xs text-text-secondary hover:border-accent/50 hover:text-text-primary"
              >
                {props.languageCode}
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
