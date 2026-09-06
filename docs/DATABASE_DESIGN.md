# DigitalScope Intelligence — 数据库设计（Phase 0 立项文档）

> 2026-09-07 · 状态：**待所有者确认**。
> 数据库：MySQL 8（utf8mb4 / InnoDB）· 库名 `dsl_intelligence` · Prisma 6
> schema 唯一所有权：本仓 `packages/database/prisma/schema.prisma`（INT-004）。
> 管理员身份不在本库（生态唯一身份体系在 platform，ADR-003/005）。

## 1. 总则

1. 命名：模型单数大驼峰（对齐 blog schema 的 Post/Tag 风格）；表即模型名。
2. 所有时间字段 `DateTime(3)` UTC 存储，展示层转 locale。
3. **查询铁律**：一律 Prisma 参数绑定；唯一 raw 场景为全文检索（§6），模板参数化、标识符静态白名单。
4. JSON 字段仅用于「无需查询的结构化载荷」（如 AI 输出、Job 统计）；需要过滤 / 排序的字段必须提升为列。
5. 软删除仅 Article（status=ARCHIVED）与 DailyBrief（status=ARCHIVED）；其余实体小体量，硬删 + 审计。

## 2. ER 总览

```mermaid
erDiagram
    Source ||--o{ Article : "抓取"
    Category ||--o{ Article : "主分类"
    Article ||--o{ ArticleTag : ""
    Tag ||--o{ ArticleTag : ""
    Article ||--o{ AiAnalysis : "AI 分析(版本化)"
    Article ||--o{ ArticleEntity : ""
    Entity ||--o{ ArticleEntity : "提及"
    DailyBrief ||--o{ DailyBriefSection : "章节"
    TrendSnapshot {
        date scopeKey 唯一
    }
    TopicTrend {
        date topicSlug 唯一
    }
    IngestJob {
        流水线观测
    }
```

## 3. 数据模型

### 3.1 Source（信源）

| 字段                       | 类型                   | 约束 / 说明                                                |
| -------------------------- | ---------------------- | ---------------------------------------------------------- |
| id                         | Int                    | PK autoincrement                                           |
| code                       | String(32)             | **unique**；稳定标识（如 `hacker-news`），URL 与显示名可变 |
| name                       | String(120)            | 展示名                                                     |
| homeUrl                    | String(768)            | 站点主页                                                   |
| feedUrl                    | String(768)?           | RSS/Atom / API 端点                                        |
| type                       | SourceType             | RSS / API / MANUAL                                         |
| tier                       | SourceTier             | T1 权威 / T2 专业 / T3 观察（参与评分权重与富化优先级）    |
| language                   | String(8)              | 主语言（zh/en/…）                                          |
| defaultCategoryId          | Int?                   | FK Category；抓取时的分类先验                              |
| fetchConfig                | Json                   | `{ intervalMinutes, maxItems, headers?, enabled }`         |
| isActive                   | Boolean                | 默认 true；false 即停抓（下线请求即时生效）                |
| lastFetchedAt / lastStatus | DateTime? / String(16) | 观测：最近抓取时间与结果（OK/PARTIAL/FAILED）              |
| createdAt / updatedAt      | DateTime               |                                                            |

索引：`code` unique；`(isActive, tier)`。

### 3.2 Category（分类，扁平 + sortOrder，MVP 不做树）

| 字段                          | 类型         | 约束 / 说明                                                                                                                          |
| ----------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| id                            | Int          | PK                                                                                                                                   |
| slug                          | String(48)   | **unique**；路由用（ai / models / chips / security / open-source / business / research / dev-tools / robotics / quantum …种子见 §8） |
| nameZh / nameEn               | String(48)   | **双语必填**（Admin 校验，生态语言政策）                                                                                             |
| descriptionZh / descriptionEn | String(200)? | 分类页导语                                                                                                                           |
| iconKey                       | String(32)?  | UI_DESIGN_PLAN 图标键                                                                                                                |
| sortOrder                     | Int          | 侧栏 / 网格排序                                                                                                                      |
| isActive                      | Boolean      | 停用即从公开端隐藏                                                                                                                   |

### 3.3 Tag（标签）与 ArticleTag

| 字段                                                | 类型    | 说明                                              |
| --------------------------------------------------- | ------- | ------------------------------------------------- |
| Tag.id / slug(unique) / name / useCount / createdAt | —       | useCount 为发布时增量维护的计数（列表热度排序用） |
| ArticleTag.articleId + entityId                     | 复合 PK | `@@id([articleId, tagId])`                        |

### 3.4 Article（文章，核心表）

| 字段            | 类型          | 约束 / 说明                                                                                                      |
| --------------- | ------------- | ---------------------------------------------------------------------------------------------------------------- |
| id              | Int           | PK                                                                                                               |
| sourceId        | Int           | FK Source                                                                                                        |
| url             | String(768)   | 原文链接（展示 + 跳转）                                                                                          |
| urlHash         | String(64)    | **unique**；SHA-256(url)，精确去重键                                                                             |
| clusterKey      | String(40)?   | 近似聚簇键（SimHash 标题桶号），同事件多源归并                                                                   |
| title           | String(300)   | 原文标题（不翻译）                                                                                               |
| language        | String(8)     | 探测语言                                                                                                         |
| author          | String(120)?  |                                                                                                                  |
| publishedAt     | DateTime      | 源发布时间（排序主键之一）                                                                                       |
| fetchedAt       | DateTime      | 入库时间                                                                                                         |
| categoryId      | Int?          | FK Category；AI 初分 → Admin 可改（改判记录入 AiAnalysis? 否——管理审计在 platform AdminActionLog）               |
| status          | ArticleStatus | 状态机见 §4                                                                                                      |
| importanceScore | Float?        | 0–100，SCORE 阶段写入（公式版本随 TrendSnapshot.formulaVersion 体系）                                            |
| summaryShort    | Text?         | AI 短摘要（2–3 句，展示主摘要；来源=AiAnalysis kind=SUMMARY_SHORT）                                              |
| contentExtract  | MediumText?   | 正文抽取**纯文本**（仅 server 内 AI 分析输入；字段级白名单永不外显、90 天清空——§7 与 PRODUCT_PLAN §10 版权策略） |
| signals         | Json?         | 外部热度：`{ hnPoints?, hnComments?, citations? }`                                                               |
| topImageUrl     | String(768)?  | OG 图（卡片背景用，可空）                                                                                        |
| rejectionReason | String(200)?  | REJECTED 时必填（Admin 或自动规则）                                                                              |
| statusChangedAt | DateTime      |                                                                                                                  |

索引：

- `urlHash` **unique**；
- `(status, categoryId, publishedAt DESC)`——列表主查询；
- `(status, importanceScore DESC)`——重要度排序；
- `(clusterKey, publishedAt)`——事件聚簇取 Top；
- FULLTEXT（迁移期手写 SQL，§5）：`ft_title_summary(title, summaryShort)` 与 `ft_content(contentExtract)`，`WITH PARSER ngram`。

### 3.5 AiAnalysis（AI 分析，可审计核心）

> 产品原则 2 的落点：**任何 AI 输出都可回溯**。一个 Article 可有多条不同 kind / 版本的分析。

| 字段                 | 类型           | 约束 / 说明                                                                     |
| -------------------- | -------------- | ------------------------------------------------------------------------------- |
| id                   | Int            | PK                                                                              |
| articleId            | Int            | FK Article（CASCADE）                                                           |
| kind                 | AiAnalysisKind | SUMMARY_SHORT / SUMMARY_POINTS / CLASSIFY / ENTITIES / BRIEF_DRAFT / TREND_NOTE |
| model                | String(64)     | 实际模型名                                                                      |
| promptVersion        | String(16)     | 代码化 Prompt 版本（如 `p2026.09.1`）                                           |
| inputHash            | String(64)     | 输入指纹（同输入不重复调用，成本护栏一部分）                                    |
| output               | Json           | zod 校验后的结构化输出（见下「输出 schema」）                                   |
| tokensIn / tokensOut | Int            | 计量                                                                            |
| costUsd              | Float?         | 估算成本（费率表配置）                                                          |
| latencyMs            | Int            |                                                                                 |
| status               | String(16)     | OK / RETRIED / FAILED（FAILED 也留痕）                                          |
| createdAt            | DateTime       |                                                                                 |

索引：`(articleId, kind, createdAt DESC)`；`(createdAt)`（成本日聚合）。

**output 结构示例（SUMMARY_POINTS，zod 定义于 packages/shared）**：

```jsonc
{
  "points": [
    // 要点列表（≤6 条）
    { "text": "…", "confidence": 0.82 },
  ],
  "entities": [
    // CLASSIFY/ENTITIES 输出同构
    { "name": "OpenAI", "type": "COMPANY", "relevance": 0.91 },
  ],
  "suggestedCategory": { "slug": "models", "confidence": 0.88 },
  "suggestedTags": ["llm", "release"],
  "language": "en",
}
```

### 3.6 Entity / ArticleEntity（实体，Phase 2 Radar 的地基）

| 字段                                                                                                                                         | 类型    | 说明                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------ |
| Entity.id / type(EntityType: COMPANY/PERSON/TECH/PRODUCT/LAB) / name / **normalizedName(unique)** / aliases(Json) / description? / createdAt | —       | normalizedName = 小写 + 全半角归一（wiki 式消歧键 v1；Phase 2 引入知识库对齐） |
| ArticleEntity.articleId + entityId                                                                                                           | 复合 PK | `@@id([articleId, entityId])`；附 relevance Float、mentionCount Int            |

### 3.7 DailyBrief / DailyBriefSection（每日简报）

| 字段                                                                                                                                                                                                        | 类型  | 说明                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------- |
| DailyBrief.id / **briefDate(Date, unique)** / status(BriefStatus) / titleZh? titleEn?                                                                                                                       | —     | 标题可空=默认「数字视野日报 · YYYY-MM-DD」                          |
| editorNote                                                                                                                                                                                                  | Text? | 编辑按语（人工）                                                    |
| metricsSnapshot                                                                                                                                                                                             | Json? | 当日 DSTI 与计数快照（简报头部展示）                                |
| generatedAt / publishedAt / publishedByAdminId / publishedByAdminName                                                                                                                                       | —     | 管理者快照（身份事实在 platform，此处仅留快照字符串，不建用户外键） |
| DailyBriefSection.id / briefId(FK) / sectionOrder / kind(BriefSectionKind: LEAD/CLUSTER/OBSERVATION/FORECAST/READING_LIST) / title / bodyMarkdown(Text) / articleRefs(Json, id 数组) / aiGenerated(Boolean) | —     | 章节正文 Markdown（受限子集，渲染层白名单）                         |

### 3.8 TrendSnapshot / TopicTrend（趋势评分，DSTI = DigitalScope Trend Score）

| 表            | 字段                                                                                                                                               | 唯一约束                                                                       |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| TrendSnapshot | snapshotDate · scope(GLOBAL/CATEGORY) · scopeKey('global' 或 category slug) · score(0–100) · delta · components(Json：四因子明细) · formulaVersion | `@@unique([snapshotDate, scope, scopeKey])`                                    |
| TopicTrend    | trendDate · topicSlug · label · score · delta · articleCount · momentum                                                                            | `@@unique([trendDate, topicSlug])`（topic 来自实体 / 标签聚合，暂无 Topic 表） |

### 3.9 IngestJob（流水线观测）

| 字段                                                                                                      | 类型       | 说明                                                                      |
| --------------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------- |
| id / kind(IngestJobKind: FETCH/DEDUP/ENRICH/SCORE/BRIEF/TREND/CLEANUP) / status(RUNNING/SUCCEEDED/FAILED) | —          | 幂等：同 kind RUNNING 存活则跳过（调度锁）                                |
| startedAt / finishedAt                                                                                    | DateTime?  |                                                                           |
| stats                                                                                                     | Json       | `{ fetched, created, duplicated, enriched, failed, tokensUsed, costUsd }` |
| error                                                                                                     | Text?      | FAILED 摘要（截断）                                                       |
| triggeredBy                                                                                               | String(64) | `cron` / `admin:<id>`                                                     |

### 3.10 HumanInsight（人工洞察层预留，MVP 建表）

> Human Insight Layer 的数据地基（所有者确认预留，2026-09-07）。
> MVP 只建表 + Admin 写入简报级按语；Phase 2 激活文章 / 事件级批注 UI（EditorBadge）。

| 字段                  | 类型               | 说明                                                                          |
| --------------------- | ------------------ | ----------------------------------------------------------------------------- |
| id                    | Int                | PK                                                                            |
| targetType            | HumanInsightTarget | ARTICLE / CATEGORY / BRIEF（多态引用，不建硬 FK；目标删除的级联清理走服务层） |
| targetId              | Int                | 挂载目标 id                                                                   |
| kind                  | HumanInsightKind   | EDITOR_NOTE（编辑按语）/ EXPERT_TAKE（专家观点）/ CORRECTION（更正）          |
| bodyMarkdown          | Text               | 受限 Markdown（同 ProseBrief 渲染白名单）                                     |
| authorName            | String(64)         | 署名快照（身份事实在 platform，不建用户外键）                                 |
| isVisible             | Boolean            | 默认 true                                                                     |
| createdAt / updatedAt | DateTime           |                                                                               |

索引：`(targetType, targetId)`；`(kind, isVisible)`。

## 4. 枚举与状态机

```
ArticleStatus:
  INGESTED ──enrich──▶ ENRICHED ──Admin 发布──▶ PUBLISHED ──过期策略──▶ ARCHIVED
     │                    │
     └──cleanup──▶ ARCHIVED └──Admin 拒绝──▶ REJECTED（rejectionReason 必填）
  （ENRICHED 是唯一可进入审核队列的状态；公开端只读 PUBLISHED）

BriefStatus:  DRAFT ──publish──▶ PUBLISHED ──下线──▶ ARCHIVED（briefDate 可重新生成 DRAFT）
Source.lastStatus: OK / PARTIAL / FAILED（观测，非状态机）
```

## 5. 索引与全文检索（MySQL 8 特殊处理）

- FULLTEXT 索引 Prisma 不支持声明 → 迁移流程：`prisma migrate dev --create-only` 后在生成的 migration.sql 中**手写追加**：

```sql
ALTER TABLE `Article`
  ADD FULLTEXT INDEX `ft_title_summary` (`title`, `summaryShort`) WITH PARSER ngram,
  ADD FULLTEXT INDEX `ft_content` (`contentExtract`) WITH PARSER ngram;
```

- ngram 解析器覆盖 CJK 分词（`ngram_token_size=2` 默认即可）；英文同样受益（ngram + 自然语言模式）。
- 索引清单汇总：§3 各表所列 + 上述两个 FULLTEXT；不建多余索引（写入频率高于查询的表克制）。

## 6. 查询模式（典型语句，全部参数绑定）

```ts
// 列表主查询（分类页/首页）
prisma.article.findMany({
  where: { status: 'PUBLISHED', categoryId: catId },
  orderBy: [{ importanceScore: 'desc' }, { publishedAt: 'desc' }],
  take: pageSize,
  skip: (page - 1) * pageSize,
})

// 全文检索（唯一 raw：$queryRaw 标签模板 → 参数化）
await prisma.$queryRaw<ArticleRow[]>`
  SELECT id, title, summaryShort, publishedAt,
         MATCH(title, summaryShort) AGAINST (${q} IN NATURAL LANGUAGE MODE) AS score
  FROM Article
  WHERE status = 'PUBLISHED'
    AND MATCH(title, summaryShort) AGAINST (${q} IN NATURAL LANGUAGE MODE)
  ORDER BY score DESC, publishedAt DESC
  LIMIT ${limit} OFFSET ${offset}`
// 列名/模式为静态字符串；用户输入 q 仅经 ${} 绑定（SQL 铁律）
```

## 7. 容量与保留策略（假设见 TECHNICAL_ARCHITECTURE §13）

| 数据                       | 增长                   | 策略                                                                                         |
| -------------------------- | ---------------------- | -------------------------------------------------------------------------------------------- |
| Article                    | ~1,500/日（≈55 万/年） | INGESTED 未富化 7 日清理；REJECTED 90 日归档；PUBLISHED 永久（body 仅纯文本摘要，行均 ~2KB） |
| AiAnalysis                 | ~300–800/日            | 永久保留（成本审计 + 可审计性核心，压缩比高的 JSON）                                         |
| contentExtract             | 大头                   | ENRICHED 后 90 天清理字段内容（置 NULL）——AI 已消费完毕，版权敏感面最小化                    |
| IngestJob                  | ~50/日                 | 保留 90 日（CLEANUP job 自清）                                                               |
| TrendSnapshot / TopicTrend | 固定小量               | 永久                                                                                         |

## 8. 迁移与种子

- `prisma migrate dev`（开发）/ `prisma migrate deploy`（部署），脚本挂 package.json `db:*`（对齐 blog 命名习惯）。
- **种子**（`packages/database/prisma/seed.ts`，幂等 upsert）：
  - 分类 10 个（ai / models / infra-chips / security / open-source / dev-tools / data / robotics / science-research / business）；
  - T1/T2 信源白名单 ~20（Hacker News API、arXiv API（Phase 2 启用）、TechCrunch RSS、The Verge RSS、Ars Technica RSS、IEEE Spectrum RSS、MIT Tech Review RSS、InfoQ、DevClass、Hacker Noon、Simon Willison blog、Google Research blog、Meta AI blog、Anthropic / OpenAI newsroom 等——最终名单实现期核实 ToS 后定）。

## 9. 备份与账户

- 备份：mysqldump --single-transaction 每日 cron、保留 7 天，并入生态统一备份结构（DATABASE_BACKUP_RESTORE_RUNBOOK.md；上线前完成一次本地恢复演练——接入指南验收项）。
- 账户（模板对齐生态 mysql-accounts.sql.example）：
  - `dsl_int_web`：SELECT-only（web 用）；
  - `dsl_int_server`：SELECT/INSERT/UPDATE/DELETE（server 用；无 DROP/ALTER——迁移用管理员账户 CI/手动执行）。

## 10. Phase 2 演进路径（本设计已预留）

| Phase 2 模块    | 届时新增                                                                                                                                             | 现有地基                                                                                                                                |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Company Radar   | CompanyProfile（entityId FK + 融资/领域/官网）、CompanyEvent（entityId + 时间线事件）                                                                | Entity(type=COMPANY) + ArticleEntity 持续积累                                                                                           |
| Research Radar  | Paper（arXiv 元数据 + AiAnalysis kind 扩展 REVIEW）                                                                                                  | Source(type=API) 已支持 arXiv 适配                                                                                                      |
| Trend Map       | Topic 表（主题实体化）+ 共现边表                                                                                                                     | TopicTrend 时序 + ArticleEntity 共现可算边权                                                                                            |
| Knowledge Graph | EntityRelation（from/to/kind：competes·invests·partners·depends_on·acquires · confidence · evidenceArticleId?）+ 实体消歧升级（别名库 / 知识源对齐） | Entity + ArticleEntity 共现积累；normalizedName 命名规范预留对齐 Blog 标签 slug——支撑 DigitalScope 全生态实体关联（跨仓走契约，不共库） |
