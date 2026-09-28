import { TokenBudget } from './ai/budget'
import { AiNotConfiguredError, createAiProvider, type AiProvider } from './ai/provider'
import { getEnv } from './config/env'
import { getPrisma } from './lib/prisma'
import { AdminService, InsightService } from './modules/admin/admin.service'
import { BriefService } from './modules/brief/brief.service'
import { EnrichService } from './modules/enrich/enrich.service'
import { PrismaEnrichRepository } from './modules/enrich/prisma-enrich.repository'
import { ImportanceService } from './modules/importance/importance.service'
import { TrendService } from './modules/trend/trend.service'
import { CleanupService } from './modules/cleanup/cleanup.service'
import { IngestService, createDefaultFetchXml } from './modules/ingest/ingest.service'
import { PrismaIngestRepository } from './modules/ingest/prisma-ingest.repository'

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
  importance: ImportanceService
  trend: TrendService
  cleanup: CleanupService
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
    }),
    admin: new AdminService(prisma),
    importance: new ImportanceService(prisma),
    trend: new TrendService(prisma),
    cleanup: new CleanupService(prisma),
    brief: new BriefService(prisma, {
      provider: aiConfigured ? provider : null,
      webPublicUrl: env.WEB_PUBLIC_URL,
      revalidateSecret: env.INTELLIGENCE_REVALIDATE_SECRET,
    }),
    insights: new InsightService(prisma),
  }
  return container
}
