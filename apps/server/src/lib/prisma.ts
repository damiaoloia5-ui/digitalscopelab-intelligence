import { PrismaClient } from '@dsl-intelligence/database'

let prisma: PrismaClient | undefined

/** server 侧 Prisma 单例（读写账户）。无 DATABASE_URL 时给出明确错误而非晦涩连接失败。 */
export function getPrisma(): PrismaClient {
  if (prisma) return prisma
  if (!process.env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL is not set — dsl-intelligence-server requires the read-write ' +
        'MySQL account (see apps/server/.env.example)',
    )
  }
  prisma = new PrismaClient({ log: ['warn', 'error'] })
  return prisma
}

export async function disconnectPrisma(): Promise<void> {
  if (prisma) {
    await prisma.$disconnect()
    prisma = undefined
  }
}
