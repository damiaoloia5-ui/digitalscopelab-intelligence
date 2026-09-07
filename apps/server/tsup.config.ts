import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // 生态内部包打进产物（对齐 platform api-server tsup 策略）；
  // Prisma client 保持 external（CJS 运行时不可被 ESM 打包，生态同款处理）
  noExternal: [/@dsl-intelligence\/(shared|database)/],
})
