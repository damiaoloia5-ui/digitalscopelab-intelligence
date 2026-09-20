import type { Metadata } from 'next'
import { IBM_Plex_Mono, Inter, Space_Grotesk } from 'next/font/google'
import './globals.css'
import { siteOrigin } from '@/lib/i18n/page-helpers'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
})
const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-ibm-plex-mono',
})

// Phase 6.7 审计修复：统一走 siteOrigin()（生产缺 NEXT_PUBLIC_SITE_URL 时 fail-fast，
// 不再把 localhost 兜底烘进 metadataBase / canonical）
const siteUrl = siteOrigin()

export const metadata: Metadata = {
  title: 'DigitalScope Intelligence',
  description: '全球科技前沿智能情报平台（DigitalScopeLab 生态）',
  metadataBase: new URL(siteUrl),
  openGraph: {
    siteName: 'DigitalScope Intelligence',
    title: 'DigitalScope Intelligence · 全球科技前沿智能情报平台',
    description: '多源采集 · 事件聚簇 · 重要性判断 · 每日简报——替你筛出今天真正重要的科技变化。',
    url: '/',
    type: 'website',
    locale: 'zh_CN',
  },
  twitter: { card: 'summary', title: 'DigitalScope Intelligence' },
  // Phase 6.5.8：生产上线开关——SITE_INDEXABLE=true（生产 env）时整站可索引；
  // 未上线/预览环境保持 noindex（默认 false，安全缺省）。
  robots: { index: process.env.SITE_INDEXABLE === 'true' },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="zh-CN"
      className={`${inter.variable} ${spaceGrotesk.variable} ${plexMono.variable}`}
    >
      <body>{children}</body>
    </html>
  )
}
