import { TokenBudget } from './ai/budget'
import { AiNotConfiguredError, createAiProvider, type AiProvider } from './ai/provider'
import { getEnv } from './config/env'
import { getPrisma } from './lib/prisma'
import { AdminService, InsightService } from './modules/admin/admin.service'
import { SourceService } from './modules/admin/sources.service'
import { BriefService, type BriefGenerateStats } from './modules/brief/brief.service'
import { EnrichService, type EnrichStats } from './modules/enrich/enrich.service'
import { PrismaEnrichRepository } from './modules/enrich/prisma-enrich.repository'
import { ImportanceService } from './modules/importance/importance.service'
import { TrendService } from './modules/trend/trend.service'
import { CleanupService } from './modules/cleanup/cleanup.service'
import { IngestService, createDefaultFetchXml } from './modules/ingest/ingest.service'
import { PrismaIngestRepository } from './modules/ingest/prisma-ingest.repository'
import { AutoPublishService, type AutoPublishStats } from './modules/publish/auto-publish.service'

/** 未配置时的占位 Provider：调用即抛 AiNotConfiguredError（由 enrich 服务降级处理）。 */
class UnconfiguredAiProvider implements AiProvider {
  readonly model = 'unconfigured'
  completeJson(): Promise<never> {
    return Promise.reject(new AiNotConfiguredError())
  }
}

export interface Container {
  ingest: IngestService
  enrich: EnrichService
  admin: AdminService
  brief: BriefService
  insights: InsightService
  sources: SourceService
  importance: ImportanceService
  trend: TrendService
  cleanup: CleanupService
  autoPublish: AutoPublishService
}

let container: Container | undefined

/** 组装根：生产装配只在这里发生（测试自建 Container 注入替身）。 */
export function getContainer(): Container {
  if (container) return container

  const env = getEnv()
  const prisma = getPrisma()

  let provider: AiProvider
  let aiConfigured = true
  try {
    provider = createAiProvider({
      baseUrl: env.AI_BASE_URL ?? '',
      apiKey: env.AI_API_KEY ?? '',
      model: env.AI_MODEL ?? '',
      timeoutMs: env.AI_TIMEOUT_MS,
      maxOutputTokens: env.AI_MAX_OUTPUT_TOKENS,
    })
  } catch {
    aiConfigured = false
    provider = new UnconfiguredAiProvider()
  }

  const enrichRepo = new PrismaEnrichRepository(prisma)
  container = {
    ingest: new IngestService({
      repo: new PrismaIngestRepository(prisma),
      fetchXml: createDefaultFetchXml({
        timeoutMs: env.INGEST_TIMEOUT_MS,
        maxBytes: env.INGEST_MAX_BYTES,
        userAgent: env.INGEST_USER_AGENT,
      }),
      fetchOptions: {
        timeoutMs: env.INGEST_TIMEOUT_MS,
        maxBytes: env.INGEST_MAX_BYTES,
        userAgent: env.INGEST_USER_AGENT,
      },
      dailyCreateLimit: env.INGEST_DAILY_CREATE_LIMIT,
    }),
    enrich: new EnrichService({
      repo: enrichRepo,
      provider,
      budget: new TokenBudget(env.AI_DAILY_TOKEN_BUDGET, {
        tokensUsedToday: () => enrichRepo.tokensUsedToday(new Date()),
      }),
      batchLimit: env.INGEST_ENRICH_BATCH,
      costPer1kIn: env.AI_COST_PER_1K_IN,
      costPer1kOut: env.AI_COST_PER_1K_OUT,
      summaryLocale: env.AI_SUMMARY_LOCALE,
    }),
    admin: new AdminService(prisma),
    importance: new ImportanceService(prisma),
    trend: new TrendService(prisma),
    cleanup: new CleanupService(prisma),
    autoPublish: new AutoPublishService(prisma),
    brief: new BriefService(prisma, {
      provider: aiConfigured ? provider : null,
      webPublicUrl: env.WEB_PUBLIC_URL,
      revalidateSecret: env.INTELLIGENCE_REVALIDATE_SECRET,
    }),
    insights: new InsightService(prisma),
    sources: new SourceService(prisma),
  }
  return container
}

export type EnrichPipelineStats = EnrichStats & { autoPublished?: AutoPublishStats }

/**
 * ENRICH 流水线步骤的单一业务路径（调度 cron 与 admin 手动触发共用）：
 * 富化后按 INTELLIGENCE_AUTO_PUBLISH 旗标自动发布。旗标关闭时与
 * container.enrich.run() 行为完全一致（F-0 默认手动模式不变）。
 */
export async function runEnrichPipeline(
  target: Container = getContainer(),
): Promise<EnrichPipelineStats> {
  const stats = await target.enrich.run()
  if (!getEnv().INTELLIGENCE_AUTO_PUBLISH) return stats
  const autoPublished = await target.autoPublish.run()
  return { ...stats, autoPublished }
}

export type BriefPipelineStats = BriefGenerateStats & {
  briefPublished?: { ok: boolean; revalidateNotified: boolean }
}

/**
 * BRIEF 流水线步骤：出草稿后按旗标自动发布当日简报。
 * brief.publish 走既有发布路径（含 web 缓存失效通知）。
 */
export async function runBriefPipeline(
  target: Container = getContainer(),
  now: () => Date = () => new Date(),
): Promise<BriefPipelineStats> {
  const stats = await target.brief.generateDraft(now())
  if (!getEnv().INTELLIGENCE_AUTO_PUBLISH) return stats
  const date = now().toISOString().slice(0, 10)
  const briefPublished = await target.brief.publish(date, null, 'auto')
  return { ...stats, briefPublished }
}
