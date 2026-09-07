/**
 * DEV ONLY 预览数据推进脚本：将开发库中真实抓取的 INGESTED 文章推进为
 * ENRICHED → PUBLISHED（人工审核语义），供 web 前端在 AI Provider 未启用
 * 阶段有真实数据可渲染。文章标题/URL/来源/正文抽取均为真实数据；
 * summaryShort 保持为空（前端诚实显示「AI 摘要待生成」）。
 *
 * 运行：DSL_PROMOTE_CONFIRM=YES_I_AM_DEV pnpm exec tsx scripts/promote-preview.ts
 */
import { PrismaClient } from '@dsl-intelligence/database'

if (process.env.NODE_ENV === 'production') {
  throw new Error('promote-preview must never run in production')
}
if (process.env.DSL_PROMOTE_CONFIRM !== 'YES_I_AM_DEV') {
  throw new Error('set DSL_PROMOTE_CONFIRM=YES_I_AM_DEV to confirm this is a dev database')
}
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required')
}

const prisma = new PrismaClient()
const LIMIT = 30

async function main(): Promise<void> {
  const candidates = await prisma.article.findMany({
    where: { status: 'INGESTED' },
    orderBy: { publishedAt: 'desc' },
    take: LIMIT,
    select: { id: true },
  })
  for (const { id } of candidates) {
    await prisma.article.update({
      where: { id },
      data: { status: 'ENRICHED', statusChangedAt: new Date() },
    })
    await prisma.article.update({
      where: { id },
      data: { status: 'PUBLISHED', statusChangedAt: new Date() },
    })
  }
  console.log(`promoted ${candidates.length} real articles to PUBLISHED (dev preview)`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
