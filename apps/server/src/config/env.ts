import { z } from 'zod'

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(3200),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  INTELLIGENCE_SERVICE_TOKEN: z.string().default('dev-intelligence-service-token'),
  INTELLIGENCE_REVALIDATE_SECRET: z.string().default('dev-intelligence-revalidate-secret'),
  INTELLIGENCE_PIPELINE_ENABLED: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
  // M1 接入 Prisma 后必填；M0 仅健康端点，允许缺失
  DATABASE_URL: z.string().optional(),

  // AI Provider（OpenAI 兼容；缺省时 enrich 任务诚实降级，不伪造结果）
  AI_BASE_URL: z.string().url().optional(),
  AI_API_KEY: z.string().optional(),
  AI_MODEL: z.string().min(1).optional(),
  AI_DAILY_TOKEN_BUDGET: z.coerce.number().int().positive().default(200_000),
  AI_TIMEOUT_MS: z.coerce.number().int().default(30_000),
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().default(1200),
  // 成本费率（USD / 1K tokens；默认 0 = 只记 tokens 不折算金额）
  AI_COST_PER_1K_IN: z.coerce.number().min(0).default(0),
  AI_COST_PER_1K_OUT: z.coerce.number().min(0).default(0),
  // AI 摘要输出语言（V0.14 #5：多语言 locale 接线——summarize/brief 文案跟随；
  // 默认 zh-CN = 简体中文生成式要点（PRODUCT_PLAN §11），en-US = 英文输出）
  AI_SUMMARY_LOCALE: z.enum(['zh-CN', 'en-US']).default('zh-CN'),

  // Ingest 抓取 / 简报 / 评分 / 趋势（INTEL-SCHED：SCORE 排 ENRICH 后半小时窗口）
  INGEST_FETCH_CRON: z.string().default('*/30 * * * *'),
  INGEST_ENRICH_CRON: z.string().default('*/15 * * * *'),
  INGEST_SCORE_CRON: z.string().default('15,45 * * * *'),
  INGEST_TREND_CRON: z.string().default('5 * * * *'),
  INGEST_BRIEF_CRON: z.string().default('0 5 * * *'),
  WEB_PUBLIC_URL: z.string().url().default('http://127.0.0.1:3300'),
  INGEST_USER_AGENT: z.string().default('DigitalScopeIntelligenceBot/0.1'),
  INGEST_TIMEOUT_MS: z.coerce.number().int().default(15_000),
  INGEST_MAX_BYTES: z.coerce.number().int().default(2_000_000),
  INGEST_ENRICH_BATCH: z.coerce.number().int().min(1).max(100).default(20),
  // 每日入库上限（2026-10-03 用户裁定：进水量匹配 AI 加工能力，避免积压）；
  // 0 = 不限（默认）。与 AI_DAILY_TOKEN_BUDGET 同一日界（服务器本地零点）。
  INGEST_DAILY_CREATE_LIMIT: z.coerce.number().int().min(0).default(0),
  // 自动驾驶（2026-10-03 用户裁定）：true = ENRICHED 文章与每日简报在流水线内
  // 自动发布（AutoPublishService / brief.publish），无需人工确认；
  // false = 维持 F-0 手动发布模式（默认，评审/开发环境不变）。
  INTELLIGENCE_AUTO_PUBLISH: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
})

export type Env = z.infer<typeof EnvSchema>

let cached: Env | undefined

/**
 * 进程级单例。校验失败 / 生产密钥为默认值时直接抛错启动失败
 * （对齐 platform api-server 的 env 守卫模式）。
 */
export function getEnv(): Env {
  if (cached) return cached

  const parsed = EnvSchema.safeParse(process.env)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
    throw new Error(`Invalid environment variables: ${issues}`)
  }

  const env = parsed.data
  if (env.NODE_ENV === 'production') {
    if (env.INTELLIGENCE_SERVICE_TOKEN === 'dev-intelligence-service-token') {
      throw new Error('INTELLIGENCE_SERVICE_TOKEN must be a real secret in production')
    }
    if (env.INTELLIGENCE_REVALIDATE_SECRET === 'dev-intelligence-revalidate-secret') {
      throw new Error('INTELLIGENCE_REVALIDATE_SECRET must be a real secret in production')
    }
  }

  cached = env
  return env
}

/** 仅测试使用：重置缓存 */
export function resetEnvCache(): void {
  cached = undefined
}
