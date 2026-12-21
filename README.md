# DigitalScopeLab Intelligence

> **全球技术前沿情报平台**
> 聚合 · 分类 · 摘要 · 分析 · 趋势预测 —— 用 AI 把信息洪流变成可行动的洞见。

[![Next.js](https://img.shields.io/badge/Next.js-16-000000)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61dafb)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-000000)](https://expressjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6)](https://www.typescriptlang.org/)
[![Prisma](https://img.shields.io/badge/Prisma-ORM-2d3748)](https://www.prisma.io/)
[![MySQL](https://img.shields.io/badge/MySQL-8-4479a1)](https://www.mysql.com/)

## 项目简介

**DigitalScopeLab Intelligence** 是一个面向技术从业者的全球技术前沿情报平台。它持续采集全球范围内的技术新闻、开源动态、产品发布、论文与行业资讯，通过 AI 能力自动完成**聚合、分类、摘要、分析与趋势预测**，并以「每日简报（Daily Brief）」与「知识图谱」的形式呈现给读者。

平台采用前后端分离的 pnpm monorepo：

- `apps/web`：Next.js 16 + React 19 + TypeScript + Tailwind CSS v4 构建的阅读端，采用 **Terminal Noir** 设计语言
- `apps/server`：Node.js + Express 5 + TypeScript + zod 构建的服务端，负责采集、AI 加工、内容管理与 API
- `packages/shared` / `packages/database` / `packages/config`：共享类型、Prisma 数据层与配置

## 核心能力

### 情报采集与加工

- **采集管线**：多来源、可配置的定时采集，统一入库去重
- **AI 四步加工**：在统一 Provider 抽象下完成分类、标签、摘要与深度分析，模型可插拔
- **每日简报（Daily Brief）**：从原始情报生成结构化日报的完整链路
- **人工洞见层（Human Insight Layer）**：编辑可在 AI 结果之上补充、修订与把关
- **趋势分析与预测**：基于历史数据的主题趋势观察

### 知识图谱

- **公司雷达**与**技术雷达**：围绕公司与技术实体构建关联网络
- 支持实体、关系与主题的持续积累，辅助技术选型与竞争观察

### 平台能力

- **生态契约**：与 DigitalScopeLab 其他产品共享用户、分类与埋点等契约
- **生产化加固**：PM2 进程管理、Nginx 反向代理、Docker 化、备份策略与接口速率限制
- **安全与配置**：环境变量集中管理、zod 严格校验、敏感信息不入库不入仓
- **质量保障**：格式检查、Lint、类型检查、测试与构建一键验证

### 设计语言：Terminal Noir

阅读端以「终端黑」为视觉基调：深色背景、等宽字体点缀、清晰的层级与克制的强调色，营造专注阅读技术情报的沉浸式体验。设计规范详见 [`docs/UI_DESIGN_PLAN.md`](docs/UI_DESIGN_PLAN.md)。

## 技术栈

| 层级 | 选型 |
|---|---|
| 阅读端 | Next.js 16、React 19、TypeScript 5.9、Tailwind CSS v4 |
| 服务端 | Node.js、Express 5、TypeScript、zod |
| 数据库 | MySQL 8 + Prisma 6（`dsl_intelligence`） |
| AI 能力 | 统一 Provider 抽象，可配置的模型与提示词 |
| 包管理 | pnpm（workspace） |
| 进程与部署 | PM2、Nginx、Docker |
| 规范 | ESLint、Prettier、TypeScript strict |

## 仓库结构

```text
.
├── apps/
│   ├── web/                   # 阅读端（Next.js，端口 3300）
│   └── server/                # 服务端 API 与任务（Express，端口 3200）
├── packages/
│   ├── shared/                # 共享类型与工具
│   ├── database/              # Prisma schema 与数据访问
│   └── config/                # 共享配置
├── docs/
│   ├── PRODUCT_PLAN.md        # 产品规划
│   ├── TECHNICAL_ARCHITECTURE.md
│   ├── DATABASE_DESIGN.md
│   ├── UI_DESIGN_PLAN.md      # Terminal Noir 设计语言
│   ├── ECOSYSTEM_INTEGRATION.md
│   └── reports/               # 验收与审计报告
├── package.json
└── pnpm-workspace.yaml
```

## 快速开始

> 环境要求：Node.js ≥ 20、pnpm ≥ 11、MySQL 8。

```bash
# 1. 安装依赖
pnpm install

# 2. 配置环境变量
cp apps/server/.env.example apps/server/.env
cp apps/web/.env.example apps/web/.env
# 填写数据库连接、AI Provider 密钥、服务地址等

# 3. 初始化数据库（详见 docs/DATABASE_DESIGN.md）
#    执行对应 Prisma 迁移 / 建表脚本

# 4. 开发模式：并行启动 web 与 server
pnpm dev

# 仅启动服务端（3200）
pnpm dev:server

# 仅启动阅读端（3300）
pnpm dev:web

# 5. 完整验证（格式 + Lint + 类型 + 测试 + 构建）
pnpm verify
```

### 常用脚本一览

| 脚本 | 作用 |
|---|---|
| `pnpm dev` / `dev:web` / `dev:server` | 启动开发服务 |
| `pnpm build` | 全 workspace 构建 |
| `pnpm lint` / `typecheck` | 代码规范与类型检查 |
| `pnpm test` | 全 workspace 测试 |
| `pnpm format` / `format:check` | 格式化与格式检查 |
| `pnpm verify` | 完整质量验证链路 |

## 里程碑

| 阶段 | 内容 | 状态 |
|---|---|---|
| M0 | 产品规划与架构设计 | 已完成 |
| M1 | 基础工程与数据模型 | 已完成 |
| M2 | 采集管线与内容入库 | 已完成 |
| M3 | AI 分类 / 摘要 / 分析 | 已完成 |
| M4 | Daily Brief 与阅读端 | 已完成 |
| M5 | 知识图谱与人工洞见层 | 已完成 |
| M6 | 生产化加固与验收 | 已完成 |

> 以上里程碑状态摘自项目 README（截至 2026-09-07）；后续演进以仓库最新文档与提交为准。

## 文档导航

- [`docs/PRODUCT_PLAN.md`](docs/PRODUCT_PLAN.md) — 产品规划
- [`docs/TECHNICAL_ARCHITECTURE.md`](docs/TECHNICAL_ARCHITECTURE.md) — 技术架构
- [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md) — 数据库设计
- [`docs/UI_DESIGN_PLAN.md`](docs/UI_DESIGN_PLAN.md) — UI 设计规划
- [`docs/ECOSYSTEM_INTEGRATION.md`](docs/ECOSYSTEM_INTEGRATION.md) — 生态集成
- [`docs/reports/`](docs/reports/) — 产品、架构、数据库、部署、安全与验收报告

## DigitalScopeLab 生态

| 仓库 | 角色 |
|---|---|
| [digitalscopelab-main](https://github.com/damiaoloia5-ui/digitalscopelab-main) | 品牌官网 |
| [digitalscopelab-admin](https://github.com/damiaoloia5-ui/digitalscopelab-admin) | 管理后台 |
| [digitalscopelab-api](https://github.com/damiaoloia5-ui/digitalscopelab-api) | 统一后端 |
| [digitalscopelab-diagram](https://github.com/damiaoloia5-ui/digitalscopelab-diagram) | 在线绘图 |
| [digitalscopelab-blog](https://github.com/damiaoloia5-ui/digitalscopelab-blog) | 博客系统 |
| [digitalscopelab-intelligence](https://github.com/damiaoloia5-ui/digitalscopelab-intelligence) | 情报平台（本仓库） |
| [digitalscopelab-open](https://github.com/damiaoloia5-ui/digitalscopelab-open) | 开源中心 |
| [digitalscopelab-tools](https://github.com/damiaoloia5-ui/digitalscopelab-tools) | 开发者工具箱 |
| [digitalscopelab-yanxi](https://github.com/damiaoloia5-ui/digitalscopelab-yanxi) | 研析考研平台 |
| [ambient-translate](https://github.com/damiaoloia5-ui/ambient-translate) | 语境翻译 |
| [InkRealm](https://github.com/damiaoloia5-ui/InkRealm) | 墨境小说创作台 |

## 项目状态

- 当前版本：`v0.13.0`
- 维护状态：持续迭代中
- 许可证：未提供开源许可证文件，保留所有权利。

## 贡献与反馈

欢迎通过 Issue 反馈问题或建议；PR 请确保 `pnpm verify` 全部通过。

---

© DigitalScopeLab. All rights reserved.
