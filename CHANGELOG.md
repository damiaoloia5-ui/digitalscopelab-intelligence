# Changelog

本仓所有重要变更记录于此。格式参照 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本遵循语义化；每里程碑一次 commit 并在此登记。

## [Unreleased]

### Added — M6 Production Hardening（2026-09-07）

- **部署物料**：PM2 ecosystem（web 3300 cluster×2 / server 3200 fork，
  dsl-* 命名）；Nginx 参考配置（含 limit_req zone 与 certbot 说明）；
  deploy.sh（verify→build→rsync→symlink→pm2 reload→健康检查→失败回滚）；
  Dockerfile.web/.server + docker-compose.yml（本地全栈）。
- **备份与恢复**：intelligence-backup.sh（mysqldump --single-transaction，
  7 天滚动）；**恢复演练实测通过**（dump→恢复库→逐表计数一致 65/19/24→清理）。
- **安全加固**：/api/search 应用层限流（30 req/min/IP，429+Retry-After）
  - Nginx limit_req 双层；六面安全复核报告（SSRF/SQL/鉴权链/输入/密钥/AI）。
- **性能核对**：ISR 300s 全量、复合索引命中、FULLTEXT、生态契约 API
  缓存 300s。
- **Final Audit 六份文档**（docs/reports/）：产品完成 / 技术架构 /
  数据库说明 / 部署文档 / 安全审计 / 功能验收清单。
- `pnpm verify` 退出码 0；Mimosa 终审完整扫描 0 findings / 0 受影响依赖。

### Added — M5 DigitalScope 生态融合（2026-09-07）

- **Blog 关联契约** `GET /api/related?q=&limit=`（公开可缓存 300s）：
  FULLTEXT 信号 + 实体匹配 → Blog 文章页「相关情报」区块（示例：AI Agent
  开发实践 → AI Agent 趋势信号）。对端接入由 blog 仓按排期实施。
- **Diagram 关联契约** `GET /api/graph/export`：实体图谱 nodes/edges JSON
  （dsl-intelligence/graph-export@1）→ 技术架构图 / 产业链图数据源。
- **DevPrompt 关联** `GET /api/devprompt/:id`（JSON / text / lang）：
  新闻事件 → 开发提示词；由信号元数据模板化生成（非 AI 撰写，输出内
  诚实声明）；Brief 详情页内嵌 DevPrompt 面板（zh/en 模板）。
- **Tools 关联钩子**：CATEGORY_TOOLS 配置驱动，空配置 = 整区隐藏
  （生态规则 12：未上线工具不出现假入口）。
- **契约文档** `docs/ECOSYSTEM_INTEGRATION.md`：四契约的调用方式、
  响应结构、对端仓接入建议与状态表（Information → Knowledge →
  Development → Tools 链路）。
- 单测：buildDevPrompt 双语模板（元数据完整 + 非 AI 声明）；
  冒烟实测：related/graph export/devprompt 三契约与页面面板全部通过；
  `pnpm verify` 退出码 0。

### Added — M4 Knowledge Graph（2026-09-07）

- **EntityRelation 模型 + 迁移**（develops/uses/competes/based_on/related_to，
  唯一约束三元组、置信度与证据文章外键、SEED/AI 来源标记；dev/test 库已应用）。
- **知识网络种子**（幂等）：19 实体（7 优先公司 OpenAI/Anthropic/Google/
  Microsoft/NVIDIA/Apple/Tesla + Transformer/LLM/GPT/CUDA/RAG/AI Agent/
  Diffusion/RLHF + ChatGPT/Claude/Gemini + DeepMind）+ 24 条基础关系
  （如 OpenAI—develops→GPT—based_on→Transformer—related_to→LLM 链路）。
  normalizedName 消歧键与 AI 实体抽取 upsert 对齐——AI 命中即自动挂网。
- **Company Radar /companies**：公司卡列表（简介 + 关联信号数排序）+
  详情页（简介 / 月度时间线 / 关联实体（关系方向 + 类型标签）/ 关联信号）。
- **Technology Radar /technologies**：与公司雷达同构（技术演进视图）。
- **Knowledge Graph /graph**：实体关系边表视图（zh/en 关系动词本地化；
  Trend Map 可视化为 Phase 2 演进）。
- 全部页面 zh/en 镜像 + ISR 300s + hreflang；词典 radar 命名空间双语。
- 冒烟：8 路由全 200，OpenAI 详情渲染关系链（GPT/ChatGPT/RLHF），
  图谱页中英文关系动词正确；`pnpm verify` 退出码 0。

### Added — M3 Intelligence Engine（2026-09-07）

- **AI Enrichment 四步正式接入**：CLASSIFY → ENTITIES → SUMMARY → **IMPACT**
  （新增影响分析：行业影响 / 开发者影响 / 前瞻观察 + 置信度，简体中文，
  AiAnalysis kind=IMPACT，AiProvider 抽象不变，仍不绑定供应商）。
- **AI 成本控制完备**：inputHash 同输入短路（缓存）、AiAnalysis 全量
  tokens/latency 记录、**costUsd 成本落库**（AI_COST_PER_1K_IN/OUT 费率
  env，默认 0 只记 tokens）、EnrichStats.costUsdToday 批次累计、
  Provider ≤2 重试 + 4xx 快速失败（M1 已备）。
- **Daily Brief 全链路**：事件聚类（当日 PUBLISHED 聚簇）→ AI Draft
  （provider 可用时起草；不可用时输出真实数据骨架 + 人工撰写区，不伪造
  AI 文案）→ Admin 审核（list/generate/get/patch/publish/unpublish，
  token 守卫）→ Publish（HMAC webhook → web /api/revalidate ISR 失效）。
  内容五段结构对齐任务书：LEAD 今日最大科技事件 / TOP_SIGNALS /
  INDUSTRY_IMPACT / DEVELOPER_IMPACT / FUTURE_WATCH（BriefSectionKind
  迁移替换）。
- **Human Insight Layer 正式启用**：HumanInsight CRUD admin 端点
  （ARTICLE/BRIEF/CATEGORY × EDITOR_NOTE/EXPERT_TAKE/CORRECTION）；
  web 端 EditorBadge（琥珀描边）与 AIBadge（电蓝）视觉对偶——简报级
  按语 + 简报洞察区 + 文章 Brief 详情洞察区全部落地。
- **web**：/brief 列表页 + /brief/[date] 详情页（zh/en 镜像，ISR 300s）、
  Dashboard 最新简报卡、受限 Markdown 渲染器（段落/列表/bold/链接，
  链接仅 http(s)，无 HTML 注入面）、/api/revalidate（HMAC+时间窗校验，
  有效 200 / 篡改 401 实测）、Brief 详情 Impact 面板升级（IMPACT 三块
  优先，SUMMARY keyPoints 回退）、导航新增简报入口。
- **迁移** `m3_impact_brief_kinds`：AiAnalysisKind+IMPACT；BriefSectionKind
  五段结构（dev/test 库均已应用）。
- **调度**：BRIEF cron（INGEST_BRIEF_CRON 默认 0 5 * * *，流水线开关门控）。
- **端到端实测**（开发库真实数据）：2026-09-06 简报生成（8 聚簇→5 段）→
  编辑按语 → 简报级 + 文章级人工洞察 → 发布（webhook 通知）→
  /brief 页面渲染五段 + EditorBadge；revalidate 签名链 有效 200/坏签名 401。
- 测试新增：composer 骨架（含空日 LEAD 占位）、HMAC 签名/过期、
  ImpactOutputSchema、FakeProvider IMPACT 分支；`pnpm verify` 退出码 0。

### Added — M2 Web 主体（2026-09-07）

- **页面定位升级为 Intelligence Brief**（所有者要求 #3）：文章即简报、
  列表即信号流（Signal Feed）、详情即 Brief——全站情报语义，非新闻门户。
- **Dashboard（终端式总览，非门户布局）**：DSTI 校准空态卡（链方法论）、
  24h/48h 真实信号统计（发布量 / 活跃分类 / 重点事件 / 活跃信源 + spark）、
  重点事件聚簇卡（同事件多源）、Impact 分析面板（AI 启用前置空态）、
  公司·技术实体关联栏、最新信号流；顶部分类信号强度条（真实计数）。
- **Intelligence Brief 详情页**：来源徽标（T1/T2/T3）/ AI 摘要卡（AIBadge
  标注，未生成时诚实空态）/ 影响分析（要点 + 置信度）/ 实体关联 chips /
  原文链接主按钮 + 免责声明 / 同聚簇报道。
- **Signal Feed + 分类页 + 标签页**：链接式筛选（分类 / 重要度 / 时间排序）、
  分页（保留 query）、热门标签侧栏、信源分级说明；分类 / 标签页复用同一
  视图（预过滤 + 标题导语）。
- **搜索**：`/search` 页 + `/api/search`（zod 校验）；MySQL FULLTEXT
  （ngram，中英文）全文检索经 Prisma 标签模板参数绑定（SQL 铁律）；
  分组结果：信号（真实）+ 公司/技术实体（真实 Entity 查询）+ 趋势组 M3
  预留（结构就位，不渲染假 tab）。
- **双语路由树**：(zh) 路由组（默认无前缀）+ /en 完整镜像（7 页 ×2）；
  词典编译期键对齐 + hreflang 三元组（zh/en/x-default）+ canonical。
- **web 只读架构落地**（INT-004）：dsl_int_web SELECT-only 账户直连；
  全部查询显式 select 白名单（contentExtract 永不出现在 web 面）；
  `safe()` 包装使 CI 无库构建降级为诚实空态、运行期 ISR（300s）回填。
- **Terminal Noir 组件库**：SiteHeader/Footer、TickerStrip、SignalStatCard
  - SparkBars（自绘 SVG）、EventCard、SignalRow、SourceBadge/CategoryChip/
    TagChip/AiBadge/EntityChip、SectionHeader/EmptyState、Pagination（链接式）。
- **方法论页**：DSTI 定位（Trend Score 非 Index）/ 四因子 / 基线校准 /
  局限性 / 免责声明（双语静态页）。
- **dev 预览脚本** `apps/server/scripts/promote-preview.ts`：将真实抓取
  文章推进为 PUBLISHED（人工审核语义，摘要留空诚实呈现待生成态）。
- 冒烟：16 路由全 200、动态页真实数据渲染、搜索 API FULLTEXT 评分生效、
  hreflang/canonical、分类/标签/404 正确；`pnpm verify` 退出码 0。

### Added — M1 数据与流水线（2026-09-07）

- **数据库落地**（packages/database）：全量 14 表 schema（Source/Category/Tag/
  Article/ArticleTag/AiAnalysis/Entity/ArticleEntity/DailyBrief/
  DailyBriefSection/TrendSnapshot/TopicTrend/IngestJob/HumanInsight），
  含 Source.reliabilityScore 可靠性评分预留（所有者要求 #5）；
  迁移 `20260906234007_init`（FULLTEXT ngram 双索引由迁移 SQL 手工追加）；
  幂等 seed（10 分类 + 第一批 5 个真实信源：OpenAI News / Ars Technica /
  MIT Technology Review / TechCrunch / Google Research——后者在当前网络
  不可达，守卫标记 FAILED 不阻塞他源）。
- **SSRF 抓取守卫**（lib/fetch-guard）：仅 http/https + 80/443；DNS 解析后
  拒绝环回/私网/保留/链路本地地址（v4+v6）；重定向手动跟随逐跳校验；
  超时 + 响应体上限（Mimosa 约束全项落地）。
- **ingest 流水线**：RSS 2.0 / Atom 解析（fast-xml-parser）→ 归一化
  （实体解码 / 正文转纯文本）→ 去重（URL 归一 + SHA-256 精确去重 +
  词元 Jaccard 近重复判定；dedup 严格先于 AI 调用——所有者要求 #4）
  → 落库 INGESTED；源级 interval 门控与 lastStatus 观测。
- **AI Provider 抽象**（所有者要求 #2）：`AiProvider` 接口 + OpenAI 兼容
  实现（chat/completions + json_object + zod 校验 + ≤2 重试 + 4xx 快速失败）
  - FakeProvider（测试替身）；版本化 prompts（classify/entities/summary，
    摘要为简体中文生成式要点）；TokenBudget 日预算护栏；AiAnalysis 全量
    可审计落库（模型/promptVersion/inputHash/tokens/延迟/状态）。
- **enrich 服务**：CLASSIFY → ENTITIES → SUMMARY_SHORT 编排；同输入同版本
  幂等短路；低置信度回退源默认分类；实体 upsert（normalizedName 消歧键，
  知识图谱预留）；无 AI 配置时诚实降级（aiNotConfigured，不伪造结果）。
- **jobs 运行器 + 调度**：IngestJob RUNNING 幂等锁（30 分钟陈旧回收）+
  SUCCEEDED/FAILED 统计落库；node-cron 双任务（流水线总开关门控）。
- **admin 最小面**（M4 由 platform 代理接入 DigitalScope Admin）：
  X-Service-Token（timing-safe）守卫下的审核队列 / moderate（发布·拒绝·
  归档，状态机纯函数校验）/ jobs 列表与手动触发 / overview；
  响应字段级白名单（contentExtract 永不外显——版权红线）。
- **测试**：62 例单测（fixtures：RSS/Atom 样本、内存仓储、FakeProvider、
  注入式 fetch/resolver）+ DB 门控集成测试（DSL_TEST_DATABASE_URL 存在时
  运行真实 MySQL 全链路：fetch→enrich→审核→发布；CI 无 Key 无库全绿）。
- **端到端实测**（开发库）：真实抓取 4 源 65 条入库 INGESTED；间隔门控
  幂等；ENRICH 无 Key 诚实降级；INGESTED→PUBLISH 被状态机拦截；
  无 token 401。
- 构建修正：@prisma/client 改为 server 直接依赖 + tsup external（生态
  api-server 同款；修复 ESM 打包动态 require 崩溃）。

### Added — M0 脚手架（2026-09-07）

- **pnpm monorepo**（pnpm@11.25.0 / Node ≥20，对齐 platform）：根
  package.json（`pnpm verify` = format:check + lint + typecheck + test +
  build）、pnpm-workspace（allowBuilds：Prisma / esbuild / unrs-resolver）、
  prettier / editorconfig（配置取自 platform）。
- **apps/server**（Express 5 + TS + zod + pino + helmet）：zod env 守卫
  （生产密钥默认值直接启动失败）、request-id / 错误信封 / 404 中间件、
  `/api/v1/health`（含 ready 检查）与端点自述、优雅停机；tsup 构建；
  supertest 集成测试 4 例。
- **apps/web**（Next.js 16.3 + React 19 + Tailwind v4 CSS-first）：
  Terminal Noir 设计 tokens（`@theme`，对应 UI_DESIGN_PLAN §2）、
  zh/en 双语路由树骨架（词典编译期对齐 + 键结构测试，复刻 blog 模式）、
  `/api/health`、安全响应头（nosniff / DENY / Referrer-Policy）、
  standalone 输出；eslint-config-next flat 原生写法。
- **packages/shared**：zod 契约（错误码与信封 / 健康响应 / 分页参数），
  web 与 server 共用；vitest 测试。
- **packages/database**：Prisma schema 所有权落位（datasource mysql，
  模型 M1 落地），postinstall 自愈 generate。
- **packages/config**：共享 tsconfig 基座（strict + noUncheckedIndexedAccess
  - verbatimModuleSyntax）。
- 双应用冒烟通过：server 3200（health/ready/自述）、web 3300
  （/、/en 200、/api/health、安全头）。
- M0 出口条件达成：`pnpm verify` 退出码 0。

### Changed — Phase 0 所有者确认反馈落地（2026-09-07）

- DSTI 更名定位为 **DigitalScope Trend Score**（趋势评分），避免过早
  绝对化；TrendSnapshot 字段 indexValue → score；UI 组件 IndexGauge →
  TrendScoreGauge，文案统一「趋势评分」。
- 新增 **Human Insight Layer 设计预留**：HumanInsight 表（MVP 建表，
  Phase 2 激活）、EditorBadge 组件与 AIBadge 视觉对偶、产品原则 7。
- **版权策略强化**：只展示摘要 + 分析，contentExtract 字段级白名单
  永不进入公开契约，90 天清空。
- Admin 来源管理增加**测试抓取 dry-run** 能力。
- 预留 **Knowledge Graph / 全生态实体关联**：EntityRelation 设计 +
  normalizedName 对齐 Blog 标签规范（跨仓走契约）。

### Added — Phase 0 立项规划（2026-09-07）

- 产品规划 `docs/PRODUCT_PLAN.md`：定位与差异化、MVP 范围与验收标准、
  DSTI 趋势指数方法论 v1、内容合规策略、语言政策、生态协同、里程碑 M0–M4。
- 技术架构 `docs/TECHNICAL_ARCHITECTURE.md`：架构决策 INT-001~008
  （独立第四仓 / pnpm monorepo / Admin 统一进 DigitalScope Admin 经
  api-server 薄代理 / schema 归本仓读写分离 / 流水线 Job 幂等 /
  AI Provider 适配层 / 契约优先 / 公开端无登录）、数据流水线、安全设计、
  部署拓扑增量（3200/3300）、platform 仓改动清单。
- 数据库设计 `docs/DATABASE_DESIGN.md`：MySQL dsl_intelligence 全量模型
  （Source/Category/Tag/Article/AiAnalysis/Entity/DailyBrief/TrendSnapshot/
  IngestJob 等）、状态机、索引与 FULLTEXT(ngram) 策略、容量与保留、
  种子信源、备份与最小权限账户。
- 页面设计 `docs/UI_DESIGN_PLAN.md`：Terminal Noir 设计语言 tokens、
  组件规格清单、路由树、Dashboard/Brief/Article/Search/Methodology 线框、
  Admin 模块页面清单、响应式与可访问性验收标准。
- 仓库基础：README、CHANGELOG、.gitignore。
