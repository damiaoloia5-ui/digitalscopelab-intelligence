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
