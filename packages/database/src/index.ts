export * from '@prisma/client'

// M1：各 app 从这里取得 PrismaClient 与模型/枚举类型（schema 所有权在本包，
// 消费方不直接依赖 @prisma/client——INT-004 单一事实源）。
