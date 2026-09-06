# Changelog

本仓所有重要变更记录于此。格式参照 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本遵循语义化；每里程碑一次 commit 并在此登记。

## [Unreleased]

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
