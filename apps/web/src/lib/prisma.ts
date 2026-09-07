import { PrismaClient } from '@dsl-intelligence/database'

let prisma: PrismaClient | undefined

/**
 * web 侧只读 Prisma 单例（dsl_int_web SELECT-only 账户，INT-004）。
 * 构建期（CI 无数据库）页面经 safe() 包装降级为空态，此处不强求连接。
 */
export function getPrisma(): PrismaClient {
  if (prisma) return prisma
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set — web requires the read-only MySQL account')
  }
  prisma = new PrismaClient({ log: ['warn', 'error'] })
  return prisma
}

/**
 * ISR 页面在 build 期会预渲染（CI 无数据库），所有数据读取必须经 safe()
 * 包裹：失败时返回 fallback 诚实空态，运行期 revalidate 后呈现真实数据。
 */
export async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn()
  } catch (err) {
    console.warn('[data] query failed, serving fallback:', err instanceof Error ? err.message : err)
    return fallback
  }
}
