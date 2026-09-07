# 部署文档（Final Audit 4/6 · 2026-09-07）

## 拓扑（申请值，正式登记于上线时进 DEPLOYMENT_TOPOLOGY.md）

| 项          | 值                                                                       |
| ----------- | ------------------------------------------------------------------------ |
| 域名        | intelligence.digitalscopelab.com（DNS + certbot）                        |
| 端口        | 3300=web（PM2 cluster ×2, 512M）；3200=server（fork, 350M，仅内网）      |
| Web root    | /var/www/digitalscopelab/intelligence（releases/<ts> + current symlink） |
| server 工件 | /opt/digitalscopelab/intelligence-server（release 工件，生产不执行 git） |
| 进程名      | dsl-intelligence-web / dsl-intelligence-server（生态命名规范）           |

## 物料（本仓）

- `deploy/pm2/ecosystem.config.cjs` — PM2 进程定义。
- `deploy/nginx/intelligence.conf.example` — Nginx server 块 + limit_req zone。
- `scripts/deploy.sh` — verify→build→rsync→symlink→pm2 reload→健康检查→
  失败回滚（TARGET=user@host ./scripts/deploy.sh）。
- `deploy/backup/intelligence-backup.sh` — 每日备份 + 7 天滚动。
- `docker/` — Dockerfile.web / Dockerfile.server / docker-compose.yml
  （本地全栈演示；生产走 PM2 + Nginx）。

## 环境变量（生产必须）

server：DATABASE_URL（读写账户）、INTELLIGENCE_SERVICE_TOKEN、
INTELLIGENCE_REVALIDATE_SECRET（生产非默认值启动守卫强制）、AI_BASE_URL/
AI_API_KEY/AI_MODEL（真实富化）、AI_COST_PER_1K__、INGEST__、
INTELLIGENCE_PIPELINE_ENABLED=true、WEB_PUBLIC_URL。
web：DATABASE_URL（只读账户）、NEXT_PUBLIC_SITE_URL、
INTELLIGENCE_REVALIDATE_SECRET。
全部条目与安全默认行为见 apps/*/.env.example。

## SSL

certbot 标准 flow：`certbot --nginx -d intelligence.digitalscopelab.com`
（80→443 重定向由 certbot 注入；续期 cron 默认）。Nginx 参考配置已预留。

## 发布与回滚

deploy.sh 内置健康检查失败自动回滚 symlink（对齐 blog deploy.sh 模式）；
数据库迁移先于发布执行（`pnpm --filter database db:migrate`），破坏性迁移
必须先确认备份存在（生态规则）。

## Admin 接入（platform 仓，上线时）

按 NEW_PRODUCT_INTEGRATION_GUIDE.md：admin-web 注册 ProductDefinition
（id=intelligence，permissions=['intelligence.manage']）+ api-server
`src/modules/intelligence/` 代理（requireAdmin + X-Service-Token 转发 +
logAdminAction(product='intelligence')）。intelligence-server 端点已全部就绪
（见 routes 自述）。
