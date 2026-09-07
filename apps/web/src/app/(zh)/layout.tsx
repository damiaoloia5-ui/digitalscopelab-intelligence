import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { dictionaries } from '@/lib/i18n/dictionaries'

const dict = dictionaries['zh-CN']

export default function ZhLayout({ children }: { children: React.ReactNode }) {
  return (
    <div lang="zh-CN">
      <SiteHeader locale="zh-CN" dict={dict} />
      {children}
      <SiteFooter locale="zh-CN" dict={dict} />
    </div>
  )
}
