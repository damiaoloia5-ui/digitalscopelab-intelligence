import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { PlatformNoticeBar } from '@/components/platform-notice-bar'
import { dictionaries } from '@/lib/i18n/dictionaries'

const dict = dictionaries['en-US']

export default function EnLayout({ children }: { children: React.ReactNode }) {
  return (
    <div lang="en">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <PlatformNoticeBar closeLabel="Dismiss notice" />
      <SiteHeader locale="en-US" dict={dict} />
      {/* 跳转锚点：各视图自带 <main>，锚点落在内容区起点 */}
      <div id="main-content" />
      {children}
      <SiteFooter locale="en-US" dict={dict} />
    </div>
  )
}
