# DigitalScope Intelligence — 技术架构（Phase 0 立项文档）

> 2026-09-07 · 状态：**待所有者确认**。
> 技术栈对齐生态现状：blog = Next.js 16.3 + React 19 + Tailwind v4 + Prisma 6；
> platform api-server = Express 5 + zod + helmet + PM2。本架构复用其已验证模式，
> 不引入生态外的第二套范式。

## 1. 架构总览

### 1.1 生态上下文（新增部分加粗）

```
                    admin.digitalscopelab.com                    intelligence.digitalscopelab.com（申请）
                    DigitalScope Admin（platform/admin-web）      **dsl-intelligence-web（Next.js 16，PM2 3300）**
                          │ /intelligence 模块（新增）                     ▲ 只读 Prisma（ISR/SSR）
                          ▼ requireAdmin + 审计                        │
        api.digitalscopelab.com ── 代理 /api/v1/admin/intelligence/* ──▶ **dsl-intelligence-server（Express 5，PM2 3200）**
        dsl-platform-api（Express 5，3000）        X-Service-Token      │  ▲ 写侧全部集中于此
                          ▲ logAdminAction(product='intelligence')      │  ├─ ingest 流水线（cron）
                          │                                          │  ├─ AI 富化（provider 适配层）
                          │                                          │  ├─ Brief 生成 / DSTI 计算
                          │                                          │  └─ admin 写 API（token 守卫）
                          └──────────── 发布链（HMAC webhook → web /api/revalidate）
                                                     │
                                          MySQL dsl_intelligence（新建）
```

### 1.2 读写分离形态（复刻 Blog 已验证的生态模式）

| 面         | 承载                                                                                            | 依据                                               |
| ---------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 公开读面   | web 直连 MySQL **只读账户**（SELECT-only），RSC + ISR                                           | Blog ContentRepository db 模式（ADR-023 读侧思路） |
| 管理写面   | Admin → api-server（requireAdmin + 审计）→ intelligence-server（service token）→ MySQL 读写账户 | Blog 预览代理 + X-CMS-Token 模式（ADR-022/024）    |
| 流水线写面 | intelligence-server 内部 cron job → MySQL 读写账户                                              | 本产品核心，生态内无先例、独立服务隔离风险         |
| 发布链     | server 发布 Brief → HMAC+时间戳 webhook → web `/api/revalidate`                                 | Blog /api/rebuild 发布链（Phase 8F）同构           |

## 2. 关键架构决策（ADR 式，编号 INT-xxx；实现期落入 docs/decisions/）

### INT-001 独立仓库（生态第四仓）

- **背景**：新产品需要 Next.js 前端 + 独立后台服务 + 重 AI 流水线，体量超过在 platform/blog 内加模块的合理边界。
- **决策**：`apps/digitalscopelab-intelligence` 独立 Git Repository；跨仓只走 HTTP + JSON 契约（生态规则 8）。
- **后果**：生态从三仓变四仓；AGENTS.md 已同步登记。

### INT-002 pnpm monorepo，双应用 + 三内部包

- **决策**：`apps/web`（Next.js）+ `apps/server`（Express 5）+ `packages/database`（Prisma schema 所有权 + 生成 client）+ `packages/shared`（zod 契约与 TS 类型）+ `packages/config`（共享 eslint/tsconfig 基座）。
- **理由**：对齐 platform 的 pnpm monorepo 形态（pnpm@11 / Node ≥20）；schema 单一事实源，web/server 共用生成 client 不跨仓。
- **后果**：包管理器统一 pnpm（本仓内），与 platform 一致；blog 的 npm 模式不适用本仓（无历史包袱）。

### INT-003 不自建 Admin：模块进 DigitalScope Admin，api-server 做薄代理

- **决策**：管理 UI = platform/admin-web 新增 `/intelligence` 模块（Product Registry 注册，permissions: `intelligence.manage`）；管理 API = api-server `src/modules/intelligence/` 路由，鉴权后以 `X-Service-Token` 转发 intelligence-server，写操作 `logAdminAction(product='intelligence')`。
- **理由**：生态铁律 1（NEW_PRODUCT_INTEGRATION_GUIDE §0）+ 唯一管理员身份体系（ADR-003/005/019）；薄代理对 platform 侵入最小（rule 11 的正当理由 = 按接入指南执行）。
- **后果**：MVP 包含一次有据的 platform 仓改动（§14 清单）；intelligence-server 不持有管理员会话逻辑。

### INT-004 schema 归本仓 `packages/database`，双账户读写分离

- **决策**：dsl_intelligence 的 Prisma schema + 迁移唯一所有权在本仓 `packages/database/prisma/schema.prisma`；web 使用只读 MySQL 账户（SELECT-only），server 使用读写账户；账户模板参照生态 mysql-accounts.sql.example。
- **理由**：产品域 schema 归产品侧仓（接入指南 §4）；只读账户是纵深防御（web 被攻破不可写库）。
- **后果**：platform 不镜像本 schema（server 是唯一写者，无 blog 式双仓同步问题，不新增 check 脚本义务）。

### INT-005 流水线 = 进程内调度 + Job 表幂等，预留队列接口

- **决策**：MVP 用 node-cron 在 server 进程内调度（fetch/dedup/enrich/score/brief/trend/cleanup）；每步写 IngestJob（RUNNING→SUCCEEDED/FAILED）做幂等与观测；调度器落在 `SchedulerPort` 接口后，未来可换 BullMQ+Redis 不动业务代码。
- **理由**：1GB VPS 约束下不引入 Redis；Job 表同时是 Admin「任务监控」的数据源。

### INT-006 AI Provider 适配层（OpenAI 兼容协议）

- **决策**：`apps/server/src/ai/provider.ts` 只依赖 OpenAI 兼容 chat/completions 协议（baseURL/model/key 全部 env 配置，可指向 GLM/OpenAI/兼容网关）；Prompt 模板代码化并带版本号；输出为 JSON，zod schema 校验后入库 AiAnalysis。
- **理由**：不锁定单一供应商；可审计性（模型 / promptVersion / inputHash / tokens / 成本）是产品原则 2。

### INT-007 契约优先（packages/shared）

- **决策**：API 请求 / 响应体、AI 结构化输出、Job 统计等 schema 全部以 zod 定义在 `packages/shared`，web / server / 未来第三方共用同一 TS 类型；API 版本前缀 `/api/v1`。
- **理由**：生态「跨仓只走契约」原则在仓内的推论；类型漂移在编译期暴露。

### INT-008 公开端无登录，鉴权接缝预留

- **决策**：MVP 游客模式（同 main/blog）；server 公开端点（仅 health）不鉴权；未来生态 SSO 落地时在 server 增加 Bearer 验签中间件，web 不感知。本仓无用户表。

## 3. 仓库结构

```
digitalscopelab-intelligence/
├── apps/
│   ├── web/                          # Next.js 16 公开站
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (public)/         # zh-CN 树（无前缀）
│   │   │   │   │   ├── page.tsx              # Dashboard
│   │   │   │   │   ├── brief/[date]/ · brief/
│   │   │   │   │   ├── articles/ · articles/[id]/
│   │   │   │   │   ├── categories/[slug]/
│   │   │   │   │   ├── tags/[slug]/
│   │   │   │   │   ├── search/
│   │   │   │   │   └── methodology/
│   │   │   │   ├── en/               # en-US 镜像树（复刻 blog 模式）
│   │   │   │   └── api/
│   │   │   │       ├── health/       # 部署探活
│   │   │   │       ├── search/       # 搜索（Prisma FULLTEXT）
│   │   │   │       └── revalidate/   # HMAC 发布链入口
│   │   │   ├── components/           # UI 组件（规格见 UI_DESIGN_PLAN）
│   │   │   ├── features/             # dashboard / brief / article 领域组件
│   │   │   └── lib/                  # i18n 词典 · 数据读取 · 工具
│   │   ├── next.config.ts            # standalone 输出 + 安全响应头
│   │   └── package.json
│   └── server/                       # Express 5 后端
│       ├── src/
│       │   ├── config/env.ts         # zod 全量 env 校验 + 生产守卫
│       │   ├── routes/               # 挂载 + 端点自述（对齐 api-server 风格）
│       │   ├── middleware/           # service-token · rate-limit · error · request-id
│       │   ├── modules/
│       │   │   ├── admin/            # 文章审核 · 分类 · 标签 · 来源 · 简报 · 任务（token 守卫）
│       │   │   ├── ingest/           # fetcher · normalizer · dedup · scheduler
│       │   │   ├── enrich/           # AI 分类 / 实体 / 摘要编排 + 预算护栏
│       │   │   ├── brief/            # 简报组装与发布链
│       │   │   ├── trend/            # DSTI 计算（formulaVersion）
│       │   │   └── health/
│       │   ├── ai/                   # provider 适配 · prompts（版本化）· 输出 schema
│       │   └── lib/                  # prisma 单例 · logger · crypto · fetch-guard
│       └── package.json
├── packages/
│   ├── database/                     # ★ schema 唯一所有权
│   │   ├── prisma/schema.prisma      # 见 DATABASE_DESIGN
│   │   ├── prisma/seed.ts            # 初始信源白名单 + 分类树
│   │   └── src/index.ts              # 导出生成 client（web/server 共用）
│   ├── shared/                       # zod 契约 + 类型 + 错误码
│   └── config/                       # 共享 eslint / tsconfig 基座
├── deploy/
│   ├── pm2/ecosystem.config.cjs      # dsl-intelligence-web(3300,cluster×2) / server(3200,fork)
│   ├── nginx/intelligence.conf.example
│   └── backup/intelligence-backup.sh # mysqldump（并入生态 cron 模式）
├── scripts/deploy.sh                 # 失败停止 + 健康检查 + 回滚（blog 模式）
├── docs/                             # 本四份文档 + decisions/
├── pnpm-workspace.yaml
└── package.json                      # verify = format:check && lint && typecheck && test && build
```

## 4. 前端架构（apps/web）

- **框架**：Next.js 16（App Router）+ React 19 + TypeScript strict。版本对齐 blog（16.3.x / 19.2.x），锁精确版本。
- **渲染策略**：
  - Dashboard / 分类 / 标签 / Brief：ISR（`revalidate` 5 分钟级 + 发布链主动 `revalidateTag`）；
  - 文章详情：ISR（按 id）；搜索：动态渲染（no-store 输入页 + API 路由）；
  - 全静态输出不适用（数据日更），不复制 blog 的纯 SSG 模式。
- **样式**：Tailwind v4 CSS-first（无 tailwind.config），tokens 定义于 `globals.css` 的 `@theme`——与 blog 一致；组件规格见 UI_DESIGN_PLAN。
- **i18n**：复刻 blog 模式——`src/lib/i18n/dictionaries.ts`（zh 为 schema，en `satisfies` 编译期对齐）+ routing 工具（zh 无前缀 / en `/en`，x-default 指向 zh）；无 middleware。
- **数据读取**：`src/lib/data/*` 只读仓储（Prisma 只读 client），页面组件不直接持有 client。
- **字体**：next/font 自托管（subset），禁止 CDN 运行时拉取。
- **输出**：`output: 'standalone'`（对齐 blog 部署形态）+ 安全响应头（CSP / X-Content-Type-Options / Referrer-Policy）。

## 5. 后端架构（apps/server）

- **框架**：Express 5 + zod + helmet + express-rate-limit + pino——对齐 platform api-server 技术选型。
- **分层**：`routes（薄） → services（领域逻辑） → repositories（Prisma 访问）`；services 不 import HTTP 概念，可单测。
- **模块边界**：
  - `admin`：全部挂 `/api/v1/admin/intelligence/*`，`requireServiceToken` 中间件（timing-safe 比较）守卫；来源 = api-server 代理，不直接暴露公网（Nginx 仅放行 health）。
  - `ingest`：SchedulerPort（node-cron 实现）→ Fetcher（信源适配：RSS/Atom 解析、HN API）→ Normalizer（字符 / 时区 / 语言探测）→ Dedup（urlHash 精确 + SimHash 标题近似聚簇）。
  - `enrich`：编排 AI 调用（分类 → 实体 → 摘要，T1 源优先），预算护栏（日 token 上限，超限降级并记录）。
  - `brief` / `trend`：日度 Job；Brief 发布走 HMAC webhook（复刻 blog /api/rebuild：签名 + 时间戳防重放）。
- **错误与日志**：pino 结构化日志 + request-id 中间件；错误统一 problem-json 风格响应（对齐 api-server response/errors 工具形态）。
- **HTTP 客户端守卫（SSRF / 恶意源防护）**：仅允许 http(s)；DNS 解析后拒绝私网 / 环回 / 链路本地地址；每源并发与频率上限；响应体大小上限；超时强制。

## 6. 数据流水线（ingest → publish）

```
[cron 每30min] FETCH      按源拉取（尊重 lastFetchedAt 与源级频率配置）
      ↓
NORMALIZE               字段规范 · 时间解析 · 语言探测 · 正文抽取(转纯文本)
      ↓
DEDUP                   urlHash 精确去重 + SimHash 标题近聚簇（同事件多源归并）
      ↓ (status: INGESTED)
ENRICH [cron 每15min]    AI 分类(单主分类+标签) → 实体抽取 → 摘要(短/要点)
      ↓ zod 校验失败→重试≤2→FAILED（不进生产）
SCORE                   importanceScore = f(源分级, engagement, 时效, 聚簇规模)
      ↓ (status: ENRICHED —— 进入 Admin 审核队列)
MODERATE (Admin)        发布 / 拒绝 / 改分类 —— logAdminAction
      ↓ (status: PUBLISHED / REJECTED)
[cron 每日 05:00] BRIEF  当日 Top 聚簇组装草稿（AI 起草章节 + 引用文章）
      ↓ Admin 编辑 → 发布 → HMAC webhook → web revalidateTag('briefs')
[cron 每日 06:00] TREND   DSTI 趋势评分计算（全局+分类）→ TrendSnapshot(formulaVersion)
[cron 每日 03:00] CLEANUP 过期 INGESTED 未富化清理 · 归档策略执行
```

## 7. API 契约（/api/v1，zod 定义于 packages/shared）

### 7.1 管理面（经 api-server 代理，service token 守卫，no-store）

| 端点                                                                                                | 用途                                                          |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `GET/POST /admin/intelligence/articles`                                                             | 审核队列列表（状态/分类/来源/搜索过滤）/ 批量发布·拒绝·改分类 |
| `GET/POST/PATCH/DELETE /admin/intelligence/categories`                                              | 分类 CRUD（zh/en 双语必填）                                   |
| `PATCH /admin/intelligence/tags`（合并）/ `GET`                                                     | 标签管理                                                      |
| `GET/POST/PATCH/DELETE /admin/intelligence/sources`                                                 | 信源 CRUD（分级/抓取配置/启停）                               |
| `GET/POST /admin/intelligence/briefs`、`PATCH /admin/intelligence/briefs/:date`、`POST .../publish` | 简报草稿生成 / 编辑 / 发布·下线                               |
| `GET/POST /admin/intelligence/jobs`                                                                 | 任务列表 / 手动触发                                           |
| `GET /admin/intelligence/overview`                                                                  | 模块总览计数                                                  |

### 7.2 公开面

web 内部经 Next API routes 直读数据库（search/revalidate/health）；**不在 server 上开公开读 API**（读面=web 直连只读库，INT-004）。生态未来经 api.* Gateway 开放 Public API 时再增只读端点（INT-008 接缝）。

### 7.3 错误码与分页

统一 `{ error: { code, message, details? } }`；分页 `?page&pageSize`（≤100）+ `total`；列表默认按重要度 / 时间排序参数白名单校验。

## 8. 安全设计

1. **SQL**：一律 Prisma（参数绑定）。唯一 raw 场景 = FULLTEXT 检索，`MATCH(...) AGAINST (? IN NATURAL LANGUAGE MODE)` 经 `$queryRaw` 标签模板传参（参数化），列名 / 模式为代码内静态白名单字符串，永不拼接用户输入（Mimosa 约束：外部输入 100% 参数绑定）。
2. **鉴权链**：Admin 会话止于 api-server（requireAdmin）；api-server ↔ server 用共享密钥 `X-Service-Token`（timing-safe 比较，生产强制非默认值启动守卫）；发布链 webhook 用 HMAC-SHA256 + 时间戳窗口（复刻 blog Phase 8F）。
3. **机密管理**：全部 env 注入，`.env.example` 同步说明 + 安全默认行为；生产 / staging 下默认值密钥直接启动失败（对齐 platform env 守卫）；密钥永不进前端 bundle（web 只有只读库凭据与 revalidate secret）。
4. **抓取面**：SSRF 守卫（§5）；信源白名单（Admin 管理）；robots / 频率尊重。
5. **内容面**：入库正文转纯文本存储（无 HTML 执行面）；AI 输出 zod 校验后才可展示；CSP 限制外部脚本为 none（自托管字体 / 无第三方 JS）。
6. **限流**：公开 API routes 限流（express-rate-limit 同型实现于 Next 层或 Nginx 层，实现期定）；admin 代理面继承 api-server 限流。
7. **字段级暴露白名单**：公开端所有查询 / 响应契约 select 显式字段；`contentExtract` **不存在于任何公开响应 schema**（packages/shared 契约层面即不定义该字段）——从契约根上杜绝正文外泄（版权策略，所有者确认强化）。

## 9. 环境变量清单（.env.example 全量）

| 变量                                             | 用途                       | 默认 / 守卫                |
| ------------------------------------------------ | -------------------------- | -------------------------- |
| `DATABASE_URL__WEB`                              | web 只读账户               | 无默认，缺失启动失败       |
| `DATABASE_URL__SERVER`                           | server 读写账户            | 无默认，缺失启动失败       |
| `INTELLIGENCE_SERVICE_TOKEN`                     | api-server↔server 共享密钥 | dev 默认值；生产非默认强制 |
| `INTELLIGENCE_REVALIDATE_SECRET`                 | 发布链 HMAC                | 同上                       |
| `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL_*`      | Provider（OpenAI 兼容）    | 流水线启用时强制存在       |
| `INTELLIGENCE_PIPELINE_ENABLED`                  | 流水线总开关（dev 可关）   | false                      |
| `AI_DAILY_TOKEN_BUDGET`                          | 日预算护栏                 | 必填数值                   |
| `INGEST_FETCH_CRON` 等                           | 调度表达式                 | 预设值                     |
| `LOG_LEVEL` / `NODE_ENV` / `PORT`（server=3200） | 运行时                     | 预设值                     |

## 10. 测试与质量门

- `pnpm verify` = `format:check && lint && typecheck && test && build`（对齐 platform 语义；每里程碑出口条件）。
- **单测重点**（vitest，对齐生态选型）：Dedup（SimHash / 聚簇）、DSTI 计算（公式快照）、enrich 编排（预算降级 / 重试 / zod 失败路径）、normalizer（脏数据样本）、API 层（supertest 集成，token 守卫 / 分页 / 错误码）、web 数据读取（只读仓储过滤逻辑）。
- 覆盖率不设数字指标，但流水线与计分层必须有用例（改坏即红）。

## 11. 可观测性

- `GET /health`（server + web）+ server `GET /health/ready`（DB 连通 + 调度器状态）——部署探活用（对齐生态 §5 健康检查表）。
- IngestJob 表 = 业务级观测（Admin 任务监控页消费）；pino JSON 日志 + request-id。

## 12. 部署拓扑增量（实现期登记进 DEPLOYMENT_TOPOLOGY.md，此处为申请值）

| 项          | 值                                                                                                                                                        |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 域名        | intelligence.digitalscopelab.com（DNS + certbot；Nginx 参照 platform 样式）                                                                               |
| 端口        | 3300 = dsl-intelligence-web（cluster ×2，512M）；3200 = dsl-intelligence-server（fork ×1，350M）——3200/3300 当前未占用                                    |
| Web root    | `/var/www/digitalscopelab/intelligence/`（releases/<ts> + current symlink，blog 模式）                                                                    |
| server 工件 | `/opt/digitalscopelab/intelligence-server/`（release 工件，生产不执行 git，对齐 api-server）                                                              |
| 发布脚本    | `scripts/deploy.sh`：verify → rsync → symlink → pm2 reload → 健康检查失败自动回滚                                                                         |
| 数据库      | MySQL `dsl_intelligence`（utf8mb4）；备份：mysqldump --single-transaction 每日 cron，保留 7 天（并入生态备份结构，见 DATABASE_BACKUP_RESTORE_RUNBOOK.md） |

## 13. 容量假设（1GB VPS 约束下的设计输入）

- 日入库预估：≤1,500 篇（信源白名单控制）；AI 富化 ≤300 篇/日（T1/T2 优先分级）；MySQL 单表年增量 Article ~50 万行——索引与归档策略按此设计（DATABASE_DESIGN §7）。
- web 与 blog 同型（cluster ×2, 512M）；server 与 api-server 同型（fork, 350M）。同机新增两进程，内存预算合计 ≤900M，需所有者确认生产机容量。

## 14. 实现期 platform 仓改动清单（M4，rule 11 的正当理由链）

| 改动                                                                                                  | 位置                                                                                                                                              | 依据           |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| ProductDefinition 注册（id=intelligence，order=40，permissions=['intelligence.manage']，nav）         | admin-web `src/registry/products.ts`                                                                                                              | 接入指南 §1    |
| `/intelligence` 模块页面（审核 / 分类 / 来源 / 简报 / 任务）+ `src/api/intelligence.ts` 数据层 + 路由 | admin-web `src/modules/intelligence/`                                                                                                             | 接入指南 §3    |
| 代理路由 + 审计                                                                                       | api-server `src/modules/intelligence/`（requireAdmin + no-store + logAdminAction(product='intelligence')）+ `routes/index.ts` 挂载 + 端点自述更新 | 接入指南 §4/§6 |
| env 新增 `INTELLIGENCE_SERVICE_TOKEN`（.env.example + 生产守卫）                                      | api-server `src/config/env.ts`                                                                                                                    | 接入指南 §4    |

## 15. 技术边界与预留

- **不做的**：Redis / 消息队列（INT-005 接口预留）、Meilisearch（MySQL FULLTEXT 先行，检索层接口化）、多语言分词服务（ngram 先行）。
- **明确的债**：SimHash 聚簇 v1 为标题级（无语义），Phase 2 升级 embedding 近邻；DSTI 权重为人工设定 v1，观察期后校准。
- **预留（所有者确认，2026-09-07）**：Human Insight Layer（HumanInsight 表，MVP 建表、Phase 2 激活，见 DATABASE_DESIGN §3.10）；Knowledge Graph 与全生态实体关联（EntityRelation 预留设计见 DATABASE_DESIGN §10；跨仓关联仍只走契约，不共库）。
- **升级路径**：三者均已被接口边界隔离（DedupPort / SearchPort / TrendFormula），替换不动模块外壳。
