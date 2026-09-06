# DigitalScope Intelligence

全球科技前沿智能情报平台（DigitalScopeLab 生态成员）。

**不是新闻搬运站**：通过 AI 对全球科技信息做聚合、分类、总结、分析与趋势
预测，把「噪声流」加工成「可决策的信号」。

## 当前状态

**Phase 0 立项规划**——四份立项文档已完成，待所有者确认后进入 M0 脚手架。

| 文档 | 内容 |
| --- | --- |
| [docs/PRODUCT_PLAN.md](docs/PRODUCT_PLAN.md) | 产品规划（定位 / MVP 范围 / DSTI 指数方法论 / 里程碑 M0–M4） |
| [docs/TECHNICAL_ARCHITECTURE.md](docs/TECHNICAL_ARCHITECTURE.md) | 技术架构（INT-001~008 决策 / 流水线 / 安全 / 部署） |
| [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) | 数据库设计（MySQL dsl_intelligence / Prisma schema / 索引与全文检索） |
| [docs/UI_DESIGN_PLAN.md](docs/UI_DESIGN_PLAN.md) | 页面设计（Terminal Noir 设计语言 / 组件规格 / 线框） |

## 技术栈（规划，对齐生态）

- **web**：Next.js 16 + React 19 + TypeScript(strict) + Tailwind v4（CSS-first）
- **server**：Node.js + Express 5 + TypeScript + zod
- **database**：MySQL 8 + Prisma 6（`dsl_intelligence`，schema 归本仓）
- **形态**：pnpm monorepo（apps/web + apps/server + packages/*）

## 生态规则（摘要，全文见工作区根目录 AGENTS.md）

- 管理后台统一进 DigitalScope Admin（本仓不自建 Admin）。
- 跨仓只走 HTTP + JSON 契约；禁止自动 git push。
- 每阶段完成：git commit + CHANGELOG + 完成报告。
