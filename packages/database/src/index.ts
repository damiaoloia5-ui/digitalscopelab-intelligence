export { PrismaClient } from '@prisma/client'

// M1：模型落地后在此提供各 app 的单例工厂（server 读写 / web 只读），
// 并导出模型类型（Article/Source/…）与受控查询辅助。
