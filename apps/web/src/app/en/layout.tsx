import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { dictionaries } from '@/lib/i18n/dictionaries'

const dict = dictionaries['en-US']

export default function EnLayout({ children }: { children: React.ReactNode }) {
  return (
    <div lang="en">
      <SiteHeader locale="en-US" dict={dict} />
      {children}
      <SiteFooter locale="en-US" dict={dict} />
    </div>
  )
}
