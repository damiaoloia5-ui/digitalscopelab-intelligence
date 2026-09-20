// DigitalScope Intelligence — PM2 进程注册（生态命名规范 dsl-*）
// 部署路径约定见 DEPLOYMENT（docs/reports/04_DEPLOYMENT.md）与生态
// DEPLOYMENT_TOPOLOGY.md（正式登记于上线时执行）。
module.exports = {
  apps: [
    {
      name: 'dsl-intelligence-web',
      cwd: '/var/www/digitalscopelab/intelligence/current',
      script: 'server.js',
      instances: 2,
      exec_mode: 'cluster',
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 3300,
        HOSTNAME: '127.0.0.1',
        // Phase 6.7 审计补遗：NEXT_PUBLIC_SITE_URL 为构建期变量（standalone 构建时
        // 烘焙），生产镜像构建必须传入——此处仅登记提醒，运行期注入不生效。
        // 构建命令示例：
        //   NEXT_PUBLIC_SITE_URL=https://intelligence.digitalscopelab.com pnpm build
        // SITE_INDEXABLE 上线开关同理（默认 noindex，Phase 6.8 上线登记项）。
      },
    },
    {
      name: 'dsl-intelligence-server',
      cwd: '/opt/digitalscopelab/intelligence-server',
      script: 'dist/index.js',
      exec_mode: 'fork',
      instances: 1,
      max_memory_restart: '350M',
      env: {
        NODE_ENV: 'production',
        PORT: 3200,
      },
    },
  ],
}
