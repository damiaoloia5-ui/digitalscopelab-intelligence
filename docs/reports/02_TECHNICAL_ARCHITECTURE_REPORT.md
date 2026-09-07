# 技术架构报告（Final Audit 2/6 · 2026-09-07）

事实源：docs/TECHNICAL_ARCHITECTURE.md（INT-001~008 决策）。本报告为终审快照。

## 形态

- 生态第四仓 `apps/digitalscopelab-intelligence`（pnpm@11.25.0 / Node ≥20）。
- apps/web（Next.js 16.3 + React 19 + Tailwind v4 CSS-first，standalone，3300）
  - apps/server（Express 5 + zod + pino，tsup 产物，3200）
  - packages/{shared,database,config}。
- 读写分离（INT-004）：web=MySQL 只读账户直连（ISR/SSR）；全部写操作在
  server（流水线 + 管理 API）；Admin 走 api-server 薄代理 + service token（INT-003）。

## 数据流水线

fetch（safeFetchText：协议/端口白名单 + DNS 私网拦截 + 逐跳重定向校验 +
体积/超时上限）→ normalize（RSS/Atom 解析、实体解码、正文转纯文本）→
dedup（URL 归一 + SHA-256 精确 + 词元 Jaccard≥0.66 近重复，先于 AI）→
enrich（CLASSIFY→ENTITIES→SUMMARY→IMPACT，AiProvider 抽象，inputHash
幂等缓存，TokenBudget 日预算，costUsd 落库）→ review（状态机
INGESTED→ENRICHED→PUBLISHED/REJECTED，纯函数校验）→ publish
（发布时标签计数）。

## 关键机制

- IngestJob RUNNING 幂等锁（30 分钟陈旧回收）+ 统计落库；node-cron 三任务
  （fetch/enrich/brief，总开关门控，手动触发端点备用）。
- 发布链：server publish → HMAC-SHA256+时间戳 webhook → web
  /api/revalidate（±5min 窗口 + timing-safe 比较）→ revalidatePath。
- Daily Brief：当日聚簇 → AI 起草（不可用时真实数据骨架 + 人工撰写区）→
  编辑（按语/章节）→ 发布。五段结构（LEAD/TOP_SIGNALS/INDUSTRY_IMPACT/
  DEVELOPER_IMPACT/FUTURE_WATCH）。
- 知识图谱：Entity(normalizedName 消歧键，AI upsert 自动挂网) +
  EntityRelation(develops/uses/competes/based_on/related_to)。
- 生态契约：/api/related、/api/graph/export、/api/devprompt/:id、Tools 钩子
  （docs/ECOSYSTEM_INTEGRATION.md）。

## 质量门禁

`pnpm verify` = format:check + lint + typecheck + test + build，每里程碑
退出码 0 才提交。测试：62+ 单测（fixtures：RSS/Atom 样本、内存仓储、
FakeProvider、注入式 fetch/resolver）+ DB 门控集成测试（CI 无库无 Key 全绿）。

## 性能

- ISR 300s（列表/详情/Radar/Brief）；搜索与生态契约 API 缓存 300s；
  Dashboard/列表查询均命中复合索引（status,categoryId,publishedAt 等）；
  FULLTEXT(ngram) 中英检索。
- 安全兜底限流：搜索 30 req/min/IP（应用层）+ Nginx limit_req 示例。
