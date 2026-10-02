/**
 * 本地环境兜底加载（无 dotenv 依赖，Node ≥20.6 process.loadEnvFile）。
 *
 * 进程环境优先：loadEnvFile 不会覆盖已注入变量——部署平台 / 评审启动器
 * 显式注入的值始终生效；本地裸 `npm run dev` 缺注入时才回退读 apps/server/.env
 * （此前 .env 从未被加载，overview 等需要 DATABASE_URL 的端点一律 500）。
 * .env 不存在（部署态）时静默跳过。
 */
try {
  process.loadEnvFile()
} catch {
  /* 无 .env——使用进程注入的环境变量 */
}
