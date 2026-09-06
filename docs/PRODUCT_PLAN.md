# DigitalScope Intelligence — 产品规划（Phase 0 立项文档）

> 2026-09-07 · 状态：**待所有者确认**（确认后进入 M0 脚手架）。
> 生态上下文：DigitalScopeLab Ecosystem v1（事实源见工作区根目录
> ECOSYSTEM_ARCHITECTURE.md / NEW_PRODUCT_INTEGRATION_GUIDE.md）。
> 本仓 docs/ 四份文档（产品 / 技术架构 / 数据库 / 页面设计）为产品事实源。

## 1. 一句话定位

**DigitalScope Intelligence：面向开发者、学生、技术人员与创业者的全球科技前沿智能情报平台——用 AI 把全球科技信息从「噪声流」加工成「可决策的信号」。**

- 域名（申请）：`intelligence.digitalscopelab.com`（备选 `intel.*`，待确认）
- 仓库：`apps/digitalscopelab-intelligence`（独立 Git Repository，生态第四仓）
- 一句话区分：**不是新闻搬运站**。新闻门户搬运「发生了什么」；
  Intelligence 回答「什么重要、为什么重要、趋势往哪走」。

## 2. 问题定义与差异化

### 2.1 目标用户今天的问题

| 用户 | 现状痛点 |
| --- | --- |
| 开发者 | 信息源分散（HN / Reddit / blog / 融资新闻 / 论文），每天花 1–2 小时刷源仍怕漏关键信号 |
| 学生 / 研究者 | 论文与工业界动态脱节，追不上技术热点的迁移路径 |
| 技术负责人 | 缺少可量化依据向管理层解释「为什么现在投入这个方向」 |
| 创业者 | 融资、竞品、平台政策变化散落在几十个来源，无聚合视图 |

### 2.2 差异化（我们与「新闻聚合站 / 廉价 AI 资讯站」的区别）

1. **信号密度而非信息量**：每条内容经 AI 结构化（要点 / 实体 / 重要度评分 / 置信度），首屏给指数与事件，不给文章瀑布流。
2. **可解释的趋势量化**：DSTI 趋势评分（§9）有公开方法论页、公式版本化，可被审视——不是拍脑袋热词榜。
3. **可审计的 AI**：每条 AI 输出记录模型、Prompt 版本、输入指纹、成本（见 DATABASE_DESIGN AiAnalysis），AIBadge 前端明示「AI 生成 + 模型 + 时间」。
4. **诚实的产品边界**：不机器假翻译、不全文转载、不伪装人工编辑；AI 摘要永远标注并可回溯原文。
5. **生态协同**：与 Blog（深度分析）、Main（品牌矩阵）、统一 Admin（管理面）形成 DigitalScopeLab 闭环，而非孤岛站点。

## 3. 目标用户与核心场景

| Persona | 场景 | 使用入口 |
| --- | --- | --- |
| 一线开发者 Alex | 早 coffee 5 分钟扫完昨日全球大事与趋势变化 | Daily Brief |
| 学生 / 研究者 Maya | 追踪某技术方向（如 LLM 推理优化）的演进脉络 | 分类页 + 标签 + Phase 2 Research Radar |
| 技术负责人 Sam | 周会前引用趋势评分说明方向热度与拐点 | Dashboard 评分 + Methodology |
| 创业者 Rin | 盯竞品与资本动向 | 分类（Business）+ Phase 2 Company Radar |

## 4. 核心价值循环

```
采集 Collect        全球信源（RSS/API 白名单）定时抓取
   ↓
聚合 Aggregate      去重、聚簇（同一事件多来源合并）、按分类归位
   ↓
分类 Classify       AI 结构化：分类 / 标签 / 实体（公司·人·技术·产品）
   ↓
总结 Summarize      AI 摘要（要点化、可审计、标注生成方式）
   ↓
分析 Analyze        重要度评分、趋势指数（DSTI）、日度简报草稿
   ↓
预测 Predict        趋势方向与动量（Phase 2 Trend Map 深化）
   ↺ 人工（Admin）审核与发布把关，信号质量回流到信源分级
```

## 5. 产品原则（写进验收的红线）

1. **信号 > 噪声**：任何列表默认按重要度 / 时间双排序，禁止无限瀑布流。
2. **AI 可审计**：无 AiAnalysis 记录的 AI 内容不得出现在生产 UI。
3. **原文优先**：摘要永远附原文链接与来源分级徽标；不全文转载（§10）。
4. **诚实空态**：无数据就显示空态说明，不造数据、不放占位假入口（对齐生态规则 7/12）。
5. **双语诚实**：UI 双语完整；内容不假翻译（§11）。
6. **管理面统一**：不自建 Admin，一切管理进 DigitalScope Admin（生态铁律）。
7. **人机分层（Human Insight Layer 预留）**：AI 内容与人工洞察严格分层标注（AIBadge / EditorBadge 对偶）；MVP 打数据地基（HumanInsight 表 + 简报编辑按语），Phase 2 激活文章 / 事件级编辑批注与专家观点。

## 6. Phase 1（MVP）范围与验收标准

> 里程碑拆分见 §15；技术实现细节见 TECHNICAL_ARCHITECTURE.md。

### 6.1 首页 Dashboard

| 能力 | 验收标准 |
| --- | --- |
| 今日科技趋势评分（DSTI） | 显示当日全局评分 + 30 日走势 + 环比变化；数据缺失时显示空态与方法论入口，不显示假评分 |
| 今日重点事件 | Top 5 事件（按重要度聚簇），每条含 AI 要点、来源数、分类、原文链接 |
| 分类入口 | 分类网格（slug 路由），数量与 Admin 分类管理一致；空分类显示计数 0 而非隐藏假数据 |
| 辅助区 | 最新 Brief 入口、近期高热标签、全局 Ticker（实时性声明为「按批次更新」） |

### 6.2 Daily Brief（每日科技简报）

| 能力 | 验收标准 |
| --- | --- |
| 简报生成 | 每日定时生成草稿（AI 聚合当日 Top 事件成节：Lead / Cluster / Observation / Forecast / Reading List） |
| 人工把关 | Admin 中可编辑章节、调整条目、发布 / 下线；**发布前不出现在公开端** |
| 简报页面 | `/brief` 列表（按月归档）+ `/brief/[date]` 详情（编辑化排版，AI 内容带 AIBadge） |
| 发布链 | Admin 发布 → 状态流转 → 触发 web 缓存失效（对齐 Blog 发布链模式） |

### 6.3 Article 系统

| 能力 | 验收标准 |
| --- | --- |
| 来源 | 每条文章展示来源徽标 + 可信分级（T1/T2/T3）+ 原文链接；来源在 Admin 管理 |
| 分类 | 每文章单主分类（AI 初分 + 人工可改）；分类页按分类聚合 |
| 标签 | 多标签；标签页 / 标签筛选可用；标签计数准确 |
| 搜索 | 标题 + 摘要全文检索（MySQL FULLTEXT，CJK 用 ngram）；支持分类 / 标签 / 来源 / 时间过滤组合 |
| 详情页 | 元信息栏（来源 / 时间 / 语言 / 分类 / 标签）+ AI 摘要卡（要点列表 + 置信度 + 实体）+ 原文跳转主按钮 |
| 审核 | 内容状态机（§DATABASE_DESIGN）；REJECTED / 未 ENRICHED 内容不可公开访问 |

### 6.4 AI Summary 模块

| 能力 | 验收标准 |
| --- | --- |
| 数据结构 | 摘要 / 分类 / 实体抽取均落 AiAnalysis（模型 / Prompt 版本 / 输入指纹 / tokens / 成本 / 延迟），可按文章回溯全部历史分析 |
| 展示 | AIBadge（AI 生成 + 模型 + 生成时间）出现在所有 AI 内容旁；点击可展开溯源信息 |
| 成本护栏 | 每日 token 预算上限，超限自动降级（跳过低优先级文章）并记录 Job 统计 |
| 结构化输出 | AI 返回 JSON 经 zod 校验；非法输出重试 ≤2 次后标记 FAILED，不进生产 |

### 6.5 Admin 后台（在 DigitalScope Admin 内，不自建）

| 能力 | 验收标准 |
| --- | --- |
| 内容管理 | 审核队列（ENRICHED 待审）：批量发布 / 拒绝 / 改分类 / 改标签；按状态 / 分类 / 来源 / 搜索过滤 |
| 分类管理 | 分类 CRUD（zh/en 双语名、排序、启停）；停用分类不出现在公开端 |
| 发布管理 | Daily Brief 草稿编辑与发布 / 下线；发布记录可查 |
| 来源管理 | 信源 CRUD（分级 / 抓取配置 / 启停）+ 测试抓取 dry-run（预览最近条目，不落库） |
| 任务监控 | IngestJob 列表 + 手动触发（抓取 / 富化 / 简报 / 指数计算） |
| 生态合规 | 经 api-server 代理（requireAdmin + logAdminAction(product='intelligence')）；Admin zh-CN 单语（生态语言政策） |

## 7. Phase 2 规划（MVP 之后，数据基础在 MVP 打底）

| 模块 | 能力 | MVP 预留的钩子 |
| --- | --- | --- |
| Company Radar | 公司档案、动态追踪、时间线 | Entity(type=COMPANY) + ArticleEntity 已持续积累 |
| Research Radar | 论文追踪、技术分析 | Source(type=API, arXiv) 预留；AiAnalysis kind 可扩展 |
| Trend Map | 科技趋势图谱（实体 / 主题关系可视化） | TopicTrend 时序 + ArticleEntity 共现数据已积累 |
| Human Insight Layer 激活 | 文章 / 事件级编辑批注、专家观点、更正（EditorBadge 呈现，与 AI 内容视觉对偶） | HumanInsight 表（MVP 建表）+ Brief editorNote 已人工标注 |
| Knowledge Graph | 实体关系图谱 + DigitalScope 全生态实体关联（跨仓走契约，不共库） | Entity / ArticleEntity 持续积累 + EntityRelation 预留设计（DATABASE_DESIGN §10） |

Phase 2 路由（`/companies` `/research` `/trends`）**不进导航**，直至真实可用（生态规则 12）。

## 8. 非目标（Phase 1 明确不做）

- 不做用户注册 / 评论 / 社交功能（公开端游客模式，与 main/blog 一致）。
- 不做全文转载或内容镜像站（仅摘要 + 归因 + 跳转，见 §10）。
- 不做机器翻译内容（原文语言原样呈现，见 §11）。
- 不做实时推送 / WebSocket（批次更新，页面明示更新节奏）。
- 不做自建独立 Admin（生态铁律 1）。

## 9. DSTI 趋势评分方法论 v1

**DSTI = DigitalScope Trend Score**（趋势评分）。初期刻意定位为 **Score**
而非 Index/指数——评分是相对量、可解释、可迭代，避免过早绝对化
（所有者确认，2026-09-07）。衡量「全球科技领域受关注与活跃程度」的
日度综合评分。

- **输入信号**（全部来自已入库数据，可回溯）：
  1. Volume：当日入库文章数（按来源可信分级加权）；
  2. Momentum：24h 量 vs 前 7 日基线的对数比值；
  3. Engagement：外部热度信号分位（HN points 等，存于 Article.signals）；
  4. Breadth：覆盖独立信源数 / 独立实体数（防单源刷量）。
- **输出**：全局评分 + 各分类评分，每日一条 TrendSnapshot（含 components 明细与 formulaVersion）。
- **基线校准**：上线前 14 天观察期数据校准，锚定均值 = 50（0–100 标尺）。
- **透明性**：`/methodology` 页公开公式、权重、版本与局限性声明；公式变更必须升 formulaVersion 并在页面公告。
- **诚实边界**：指数是趋势参考，不构成投资建议（页面固定声明）。

## 10. 内容合规与版权策略

1. **只展示摘要与分析，不公开转载正文**（所有者确认强化，2026-09-07）：正文抽取（contentExtract）仅作为 server 内网 AI 分析输入，**永不进入任何公开端点 / 响应契约**（字段级白名单强制，见 TECHNICAL_ARCHITECTURE §8），90 天后清空；公开端只有标题 + AI 摘要 / 分析 + 元数据 + 原文链接。
2. **归因与分级**：每条内容展示来源名 + 可信分级 + 原文直链。
3. **信源白名单 + 善意使用**：仅采集公开 RSS / 开放 API，遵守 robots 与各源 ToS；信源可申请剔除（Source.isActive 即时下线）。
4. **AI 标注**：所有 AI 生成内容带 AIBadge；摘要为「生成式概括」而非翻译，不冒充原文。
5. **用户内容**：MVP 无 UGC；未来如有，须先建审核机制再上线。

## 11. 语言政策（对齐生态，按 Blog 模式）

- **UI 双语完整**：zh-CN 默认树（无前缀）+ en-US 镜像树（/en），词典编译期对齐（zh 为 schema 定义方，en `satisfies` 校验）——复刻 blog 仓已验证模式。
- **内容 locale 独立**：文章 / 简报内容按来源语言呈现，按 locale 过滤，不机器假翻译；无对应内容时诚实空态。
- **AI 中文摘要属生成而非翻译**：对英文内容的中文要点摘要是产品核心价值（AI 生成、标注、可溯源），与「机器假翻译」的边界在产品内固定声明。
- **Admin**：zh-CN 单语言（DigitalScope Admin 统一政策）。

## 12. 生态协同（统一与互通）

- **统一品牌**：视觉语言与 DigitalScopeLab 生态一致（色板 / 字体 / 组件气质详见 UI_DESIGN_PLAN §2），站点页脚挂生态导航（apex / blog / diagram）。
- **统一用户体系规划**：MVP 公开端零登录（与 main/blog 一致）；管理员复用 platform 唯一身份体系（生态 ADR-003/005/019）。**本仓不自建任何用户表**；未来生态级公开账户 / SSO 落地时，intelligence-server 的 API 层预留 `Authorization: Bearer` 令牌验签接缝。
- **跨站数据互通**：跨仓只走 HTTP + JSON 契约（生态规则 8）：
  - v1：Admin（platform）↔ intelligence-server（service token）管理面；web ↔ MySQL 只读读面；
  - 上线后：Main 产品矩阵登记 ServiceItem（双语，指向 intelligence.*）；
  - 实体关联预留：Entity 归一化命名体系未来对齐 Blog 标签 / Main ServiceItem，形成全生态知识图谱（跨仓仍只走契约，不共库）；
  - 未来：深度分析文章可由 Blog 引用 / 联动（Blog 侧决策）；生态 Public API 经 api.* Gateway 统一开放时，intelligence 提供只读端点接入。

## 13. 成功指标（上线后 90 天观察）

| 维度 | 指标 |
| --- | --- |
| 北极星 | 周活跃情报消费者（读取 ≥1 个 Brief 或 ≥3 篇 Article 详情 / 周） |
| 信号质量 | Brief 发布准时率 ≥95%；AI 摘要人工驳回率 ≤10% |
| 检索价值 | 搜索使用率（会话含搜索占比）；分类页渗透率 |
| 回访 | 7 日回访率；Brief 打开率 |
| 成本 | 日均 AI 成本 / 千篇入库文章（护栏：预算内） |

## 14. 风险与对策

| 风险 | 对策 |
| --- | --- |
| 版权 / 采集合规争议 | §10 白名单 + 仅摘要 + 可剔除机制；法务敏感源不入白名单 |
| AI 成本失控 | 每日 token 预算 + 分级富化（T1 优先）+ 成本审计表 |
| 数据质量（源劣化 / 偏差） | 来源分级可调 + 人工审核队列 + 指数 Breadth 因子防单源操纵 |
| 冷启动无内容 | seed 信源 ≥20 个 + 上线前 14 天校准期积累；空态诚实展示 |
| 技术债（堆代码） | 本四份文档先行 + ADR 式决策记录 + 每里程碑 verify 门禁 |

## 15. 里程碑计划（每阶段完成 = git commit + CHANGELOG + 完成报告）

| 里程碑 | 内容 | 出口条件 |
| --- | --- | --- |
| **M0 脚手架** | pnpm monorepo（web + server + shared/database）、TS/Tailwind v4 基建、env 守卫、health 端点、verify 脚本 | `pnpm verify` 全绿；两应用可启动 |
| **M1 数据与流水线** | Prisma schema + 迁移 + seed；ingest（fetch→normalize→dedup）；AI 富化（分类 / 实体 / 摘要）+ 成本护栏；IngestJob | 端到端跑通 ≥3 个真实 RSS 源入库并富化 |
| **M2 Web 主体** | 设计 tokens + 组件库；Dashboard（无指数版）/ 文章列表 / 详情 / 搜索；i18n 双语树 | 双语全页可浏览；搜索 / 过滤可用；空态诚实 |
| **M3 简报与指数** | DSTI 计算 + Dashboard 指数区；Brief 生成 / 编辑 / 发布链；/methodology | 连续 3 日自动简报草稿 + 指数快照落库 |
| **M4 Admin 接入与部署** | platform 仓：Product Registry + /intelligence 模块 + api-server 代理 + 审计；部署物（nginx / PM2 / deploy.sh / 备份 cron）；生态文档登记 | NEW_PRODUCT_INTEGRATION_GUIDE §9 验收清单全过 |
