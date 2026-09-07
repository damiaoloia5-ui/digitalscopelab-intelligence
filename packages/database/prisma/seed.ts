/**
 * dsl_intelligence 种子数据（幂等 upsert）。
 * 第一批真实信源（所有者确认 3–6 个：官方源 + 高质量科技媒体，M1）：
 *   T1：Google Research Blog（官方）、OpenAI News（官方）、Ars Technica（媒体）
 *   T2：MIT Technology Review（媒体）、TechCrunch（媒体）
 * feed 可用性在 M1 端到端验证中核实；失效源由 Admin 停用，不删数据。
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const categories = [
  { slug: 'ai', nameZh: '人工智能', nameEn: 'AI', sortOrder: 10 },
  { slug: 'models', nameZh: '模型与训练', nameEn: 'Models & Training', sortOrder: 20 },
  { slug: 'infra-chips', nameZh: '基础设施与芯片', nameEn: 'Infra & Chips', sortOrder: 30 },
  { slug: 'security', nameZh: '安全', nameEn: 'Security', sortOrder: 40 },
  { slug: 'open-source', nameZh: '开源', nameEn: 'Open Source', sortOrder: 50 },
  { slug: 'dev-tools', nameZh: '开发者工具', nameEn: 'Dev Tools', sortOrder: 60 },
  { slug: 'data', nameZh: '数据与数据库', nameEn: 'Data & Databases', sortOrder: 70 },
  { slug: 'robotics', nameZh: '机器人', nameEn: 'Robotics', sortOrder: 80 },
  { slug: 'science-research', nameZh: '科研前沿', nameEn: 'Science & Research', sortOrder: 90 },
  { slug: 'business', nameZh: '商业与资本', nameEn: 'Business & Capital', sortOrder: 100 },
]

const sources = [
  {
    code: 'google-research',
    name: 'Google Research Blog',
    homeUrl: 'https://research.google/blog/',
    feedUrl: 'https://research.google/blog/rss/',
    tier: 'T1' as const,
    language: 'en',
    defaultCategorySlug: 'ai',
    fetchConfig: { intervalMinutes: 60, maxItems: 15 },
  },
  {
    code: 'openai-news',
    name: 'OpenAI News',
    homeUrl: 'https://openai.com/news/',
    feedUrl: 'https://openai.com/news/rss.xml',
    tier: 'T1' as const,
    language: 'en',
    defaultCategorySlug: 'models',
    fetchConfig: { intervalMinutes: 60, maxItems: 15 },
  },
  {
    code: 'ars-technica',
    name: 'Ars Technica',
    homeUrl: 'https://arstechnica.com/',
    feedUrl: 'https://arstechnica.com/feed/',
    tier: 'T1' as const,
    language: 'en',
    defaultCategorySlug: 'science-research',
    fetchConfig: { intervalMinutes: 30, maxItems: 20 },
  },
  {
    code: 'mit-technology-review',
    name: 'MIT Technology Review',
    homeUrl: 'https://www.technologyreview.com/',
    feedUrl: 'https://www.technologyreview.com/feed/',
    tier: 'T2' as const,
    language: 'en',
    defaultCategorySlug: 'ai',
    fetchConfig: { intervalMinutes: 60, maxItems: 15 },
  },
  {
    code: 'techcrunch',
    name: 'TechCrunch',
    homeUrl: 'https://techcrunch.com/',
    feedUrl: 'https://techcrunch.com/feed/',
    tier: 'T2' as const,
    language: 'en',
    defaultCategorySlug: 'business',
    fetchConfig: { intervalMinutes: 30, maxItems: 20 },
  },
]

async function main(): Promise<void> {
  for (const c of categories) {
    await prisma.category.upsert({
      where: { slug: c.slug },
      update: { nameZh: c.nameZh, nameEn: c.nameEn, sortOrder: c.sortOrder },
      create: { ...c, descriptionZh: null, descriptionEn: null },
    })
  }

  for (const s of sources) {
    const defaultCategory = await prisma.category.findUnique({
      where: { slug: s.defaultCategorySlug },
    })
    if (!defaultCategory) throw new Error(`seed: category ${s.defaultCategorySlug} missing`)

    const existing = await prisma.source.findUnique({ where: { code: s.code } })
    if (existing) {
      await prisma.source.update({
        where: { code: s.code },
        data: {
          name: s.name,
          homeUrl: s.homeUrl,
          feedUrl: s.feedUrl,
          tier: s.tier,
          language: s.language,
          defaultCategoryId: defaultCategory.id,
          fetchConfig: s.fetchConfig,
        },
      })
    } else {
      await prisma.source.create({
        data: {
          code: s.code,
          name: s.name,
          homeUrl: s.homeUrl,
          feedUrl: s.feedUrl,
          type: 'RSS',
          tier: s.tier,
          language: s.language,
          defaultCategoryId: defaultCategory.id,
          fetchConfig: s.fetchConfig,
          isActive: true,
        },
      })
    }
  }

  const counts = {
    categories: await prisma.category.count(),
    sources: await prisma.source.count(),
  }
  console.log(`seed ok: ${counts.categories} categories, ${counts.sources} sources`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
