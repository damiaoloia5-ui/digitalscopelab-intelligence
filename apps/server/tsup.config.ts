import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // 生态内部包打进产物（对齐 platform api-server tsup 策略）
  noExternal: [/@dsl-intelligence\/.*/],
})
