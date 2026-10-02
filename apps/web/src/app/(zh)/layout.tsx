import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { PlatformNoticeBar } from '@/components/platform-notice-bar'
import { dictionaries } from '@/lib/i18n/dictionaries'

const dict = dictionaries['zh-CN']

export default function ZhLayout({ children }: { children: React.ReactNode }) {
  return (
    <div lang="zh-CN">
      <a href="#main-content" className="skip-link">
        跳到主要内容
      </a>
      <PlatformNoticeBar closeLabel="关闭公告" />
      <SiteHeader locale="zh-CN" dict={dict} />
      {/* 跳转锚点：各视图自带 <main>，锚点落在内容区起点 */}
      <div id="main-content" />
      {children}
      <SiteFooter locale="zh-CN" dict={dict} />
    </div>
  )
}
