# DigitalScope Intelligence

全球科技前沿智能情报平台（DigitalScopeLab 生态成员）。

**不是新闻搬运站**：通过 AI 对全球科技信息做聚合、分类、总结、分析与趋势
预测，把「噪声流」加工成「可决策的信号」。

## 当前状态

**M1 数据与流水线已完成（2026-09-07）**——`pnpm verify` 全绿（62 单测 +
DB 门控集成测试）；开发库端到端实测：真实 RSS 抓取 4 源 65 条入库、
dedup 幂等、AI 未配置时诚实降级、审核状态机与 service token 守卫生效。
**真实 AI 富化待所有者提供 OpenAI 兼容端点后即可启用**（仅 env 变更）。
下一里程碑：M2 Web 主体（Dashboard / 文章 / 搜索 / 设计系统）。

| 文档                                                             | 内容                                                                  |
| ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| [docs/PRODUCT_PLAN.md](docs/PRODUCT_PLAN.md)                     | 产品规划（定位 / MVP 范围 / DSTI 评分方法论 / 里程碑 M0–M4）          |
| [docs/TECHNICAL_ARCHITECTURE.md](docs/TECHNICAL_ARCHITECTURE.md) | 技术架构（INT-001~008 决策 / 流水线 / 安全 / 部署）                   |
| [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md)               | 数据库设计（MySQL dsl_intelligence / Prisma schema / 索引与全文检索） |
| [docs/UI_DESIGN_PLAN.md](docs/UI_DESIGN_PLAN.md)                 | 页面设计（Terminal Noir 设计语言 / 组件规格 / 线框）                  |

## 仓库结构

```
apps/
  web/       # Next.js 16 公开站（zh-CN 默认树 + /en 镜像树，端口 3300）
  server/    # Express 5 后端（采集流水线 + AI 富化 + 管理写 API，端口 3200）
packages/
  shared/    # zod 契约与类型（错误信封 / 健康端点 / 分页）
  database/  # Prisma schema 唯一所有权（dsl_intelligence；M1 落模型）
  config/    # 共享 tsconfig 基座
```

## 开发

```bash
pnpm install
pnpm dev          # 双应用并行（server:3200 / web:3300）
pnpm verify       # 质量门禁：format:check + lint + typecheck + test + build
```

## 技术栈（对齐生态）

- **web**：Next.js 16 + React 19 + TypeScript(strict) + Tailwind v4（CSS-first）
- **server**：Node.js + Express 5 + TypeScript + zod
- **database**：MySQL 8 + Prisma 6（`dsl_intelligence`，schema 归本仓）
- **形态**：pnpm monorepo（apps/web + apps/server + packages/*）

## 生态规则（摘要，全文见工作区根目录 AGENTS.md）

- 管理后台统一进 DigitalScope Admin（本仓不自建 Admin）。
- 跨仓只走 HTTP + JSON 契约；禁止自动 git push。
- 每阶段完成：git commit + CHANGELOG + 完成报告。
