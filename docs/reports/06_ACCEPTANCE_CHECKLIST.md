# 功能验收清单（Final Audit 6/6 · 2026-09-07）

> 全部条目在本机开发库实测通过（证据见各里程碑 CHANGELOG）。

## 平台底线（总体开发原则）

- [x] 不破坏生态架构（第四仓 + 契约互通，未改其他仓）
- [x] 不重复建设 Admin（管理面 API + service token，待 platform 挂载 UI）
- [x] AI 输出全量可审计（AiAnalysis 六字段 + costUsd）
- [x] 不发布未经审核的 AI 内容（状态机：仅 ENRICHED→PUBLISHED；Brief DRAFT→人工审核→PUBLISH）
- [x] 不复制新闻全文（contentExtract 永不外显 + 90 天清理策略 + 摘要/归因/跳转）
- [x] 技术体系：Next.js / React / Tailwind / Express / Prisma / MySQL
- [x] 每阶段：文档更新 + git commit + pnpm verify（退出码 0）+ 报告
- [x] 未自动 git push（本地 8 commits，无 remote）

## M3 Intelligence Engine

- [x] AI 四步富化（摘要/关键点/分类/实体/影响分析）走 AiProvider 抽象（OpenAI 兼容 env）
- [x] 成本控制：inputHash 缓存短路 / 重复跳过 / token 统计 / costUsd 记录 / 失败重试
- [x] Daily Brief：聚簇→AI Draft（无 Key 诚实骨架）→Admin 审核→Publish（HMAC→ISR 实测 200/401）
- [x] 五段结构：今日最大科技事件 / Top Signals / Industry Impact / Developer Impact / Future Watch
- [x] Human Insight Layer 启用：编辑观点（按语/专家/更正），AIBadge 与 EditorBadge 明确区分

## M4 Knowledge Graph

- [x] Entity 五型（Company/Person/Technology/Product/Research-Lab）
- [x] /companies：7 优先公司（简介/最新事件/技术方向/时间线）
- [x] /technologies：技术演进（相关新闻/公司）
- [x] EntityRelation 五关系（develops/uses/competes/based_on/related_to）+ OpenAI→GPT→Transformer→LLM 链路种子
- [x] /graph 关系视图（zh/en）

## M5 生态融合

- [x] Blog 关联：/api/related 契约（实测返回信号+实体）
- [x] Diagram 关联：/api/graph/export（nodes/edges 实测）
- [x] DevPrompt 关联：/api/devprompt/:id + Brief 页面板（实测，标注非 AI 模板生成）
- [x] Tools 关联：配置钩子（空配置隐藏，未上线不出现）

## M6 Production Hardening

- [x] 性能：ISR 300s 全静态化页面 / 索引核对 / FULLTEXT / 契约 API 缓存 300s
- [x] 安全：SSRF 九例单测 / token+HMAC 鉴权实测 / 搜索限流 30r/m / zod 全入口
- [x] 部署：PM2 / Nginx(含 SSL 说明) / Docker+compose / deploy.sh（健康检查+回滚）
- [x] 备份：backup 脚本 + 恢复演练实测（65/19/24 计数一致）

## 终审产物

- [x] 六份报告：产品 / 架构 / 数据库 / 部署 / 安全 / 本清单（docs/reports/）
- [x] Mimosa 完整审计 0 findings / 0 受影响依赖（M6 终审轮）
- [x] 16+ 公开路由双语全绿；词典键结构测试通过

## 上线前待办（依赖外部输入，不阻塞本审计）

1. OpenAI 兼容端点凭据 → 真实 AI 富化 + Brief AI 起草
2. platform 仓 /intelligence Admin 模块挂载（指南 §1-4）
3. DSTI 14 天校准 → 评分区激活
4. 域名/DNS/证书 + 生态登记（DOMAIN_PLAN / TOPOLOGY / REGISTRY）
