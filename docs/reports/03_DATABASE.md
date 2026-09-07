# 数据库说明（Final Audit 3/6 · 2026-09-07）

事实源：docs/DATABASE_DESIGN.md。库：MySQL 8 `dsl_intelligence`
（utf8mb4_0900_ai_ci / InnoDB），Prisma schema 所有权在本仓
packages/database（INT-004）。

## 表清单（16 表 + 迁移历史）

| 域   | 表                                                                             | 说明                                                                                      |
| ---- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| 采集 | Source（含 reliabilityScore 预留）、Category、Tag、ArticleTag                  | 信源分级 T1/T2/T3；分类双语                                                               |
| 内容 | Article（urlHash 唯一 / clusterKey / 白名单字段；contentExtract 仅 server 内） | 状态机 INGESTED→ENRICHED→PUBLISHED/REJECTED/ARCHIVED                                      |
| AI   | AiAnalysis                                                                     | 六种 kind（含 IMPACT）；模型/promptVersion/inputHash/tokens/costUsd/延迟/状态——全量可审计 |
| 图谱 | Entity（normalizedName 消歧键）、ArticleEntity、EntityRelation（M4，五种关系） | AI upsert 自动挂网                                                                        |
| 简报 | DailyBrief、DailyBriefSection（五段结构）                                      | DRAFT→PUBLISHED→ARCHIVED                                                                  |
| 趋势 | TrendSnapshot（score 0-100 + formulaVersion）、TopicTrend                      | DSTI 待校准启用                                                                           |
| 运维 | IngestJob（幂等锁+统计）、HumanInsight（人工洞察层）                           | —                                                                                         |

## 索引与检索

- 列表主查询：`(status, categoryId, publishedAt DESC)`、
  `(status, importanceScore DESC)`、`(clusterKey, publishedAt)`。
- FULLTEXT（ngram，迁移 SQL 手工追加）：`ft_title_summary(title, summaryShort)`
  与 `ft_content(contentExtract)`；检索走 Prisma 标签模板参数绑定。
- 唯一约束：urlHash、normalizedName、(snapshotDate,scope,scopeKey)、
  (fromEntityId,toEntityId,kind)。

## 迁移与种子

- 迁移：`*_init`（14 表 + FULLTEXT）→ `*_m3_impact_brief_kinds`（枚举演进）
  → `*_m4_entity_relation`。dev/test 库同步应用；`prisma migrate deploy` 部署。
- 种子（幂等）：db:seed（10 分类 + 5 信源）、db:seed:entities（19 实体 +
  24 关系知识网络）。

## 账户与备份

- 最小权限：dsl_int_server（DML）/ dsl_int_web（SELECT-only）/ dsl_backup
  （仅备份脚本所需）。
- 备份：deploy/backup/intelligence-backup.sh（mysqldump --single-transaction，
  每日 cron，保留 7 天）。**恢复演练已实测**（2026-09-07）：dump→恢复至
  恢复库→逐表计数一致（Article 65 / Entity 19 / EntityRelation 24）→清理。
