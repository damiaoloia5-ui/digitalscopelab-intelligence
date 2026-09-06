# DigitalScope Intelligence — 页面设计方案（Phase 0 立项文档）

> 2026-09-07 · 状态：**待所有者确认**。
> 风格坐标：**Bloomberg Terminal**（数据密度 · 终端感 · 等宽数字）×
> **MIT Technology Review**（编辑克制 · 阅读节奏）× **Apple Vision Pro UI**
> （层次 · 通透 · 克制景深）。
> 实现载体：Tailwind v4 CSS-first tokens（`@theme`），对齐 blog 仓基建。

## 1. 设计定位与反模式

**一句话**：像终端一样给数据，像杂志一样给文字，像仪器一样给趋势。

反模式清单（验收时逐条对照）：

- ✗ 新闻门户：大图轮播、红点、信息瀑布、无限下拉。
- ✗ 廉价 AI 站：紫色渐变、玻璃拟态滥用、发光标题、机器翻译腔。
- ✗ 假数据感：无来源的百分比、无方法论的指数、无标注的 AI 文案。
- ✗ 装饰性动画：视差、粒子、自动播视频。

## 2. 设计语言 Tokens（`src/app/globals.css → @theme`）

### 2.1 色彩 —— 「Terminal Noir」暗色优先

| Token                    | 值                                        | 用途                                          |
| ------------------------ | ----------------------------------------- | --------------------------------------------- |
| `--color-bg-base`        | `#05070D`                                 | 页面底                                        |
| `--color-bg-raised`      | `#0B1220`                                 | 卡片 / 面板                                   |
| `--color-bg-overlay`     | `rgba(18,26,43,.72)` + backdrop-blur 12px | 浮层（Vision Pro 层次，仅导航 / 抽屉 / 弹层） |
| `--color-line`           | `rgba(148,163,184,.14)`                   | 1px 分隔线（数据密度靠线不靠块）              |
| `--color-text-primary`   | `#E6EAF2`                                 | 主文本                                        |
| `--color-text-secondary` | `#94A3B8`                                 | 次文本                                        |
| `--color-text-faint`     | `#64748B`                                 | 元信息                                        |
| `--color-accent`         | `#4DA3FF`（电蓝）                         | 主交互 / 链接 / 指数主色                      |
| `--color-signal-up`      | `#34D399`                                 | 指数上涨 / 正向                               |
| `--color-signal-down`    | `#FB7185`                                 | 下跌 / 负向                                   |
| `--color-signal-neutral` | `#F59E0B`                                 | 中性 / 观察                                   |
| `--color-tier-1/2/3`     | `#4DA3FF` / `#94A3B8` / `#64748B`         | 信源可信分级徽标                              |

- 暗色为默认主题；`Paper`（浅色）token 同步定义（`--color-paper-*`）但 **MVP 不启用**（切换器 Phase 2；避免首版做半套）。
- 对比度：正文 ≥ 4.5:1，大号数据 ≥ 3:1（§8）。

### 2.2 字体（next/font 自托管）

| Token            | 字体                         | 用途                                          |
| ---------------- | ---------------------------- | --------------------------------------------- |
| `--font-display` | Space Grotesk + Noto Sans SC | 页面 H1/H2、指数大数字（数字用 tabular-nums） |
| `--font-body`    | Inter + Noto Sans SC         | 正文                                          |
| `--font-mono`    | IBM Plex Mono                | 数据列、时间戳、代码、Ticker                  |

字号阶（rem）：`12 / 13 / 15 / 17 / 20 / 28 / 40 / 56`；行高：正文 1.7（阅读页）、数据 1.3。

### 2.3 网格与间距

- 12 列网格，gutter 24px；页面 max-width：Dashboard / 列表 1440px，阅读页（Brief / Article）720px。
- 8pt 间距阶；卡片内边距 20px；密度原则：**Dashboard 行高紧凑（列表行 56–64px），阅读页舒展**。

### 2.4 动效（克制的仪器感）

- 时长 150–250ms，仅 fade + 8px translate；`prefers-reduced-motion` 全局关闭。
- 允许：Sparkline 描边渐入（一次）、数字滚动（指数卡，≤600ms）。
- 禁止：视差、循环发光、粒子、autoplay。

### 2.5 数据可视化基线

- 图表自绘 SVG（Sparkline / 迷你柱 / 热力格），零第三方图表依赖进首屏；Trend Map（Phase 2）再引入 d3-force。
- 所有图表：无 3D、无渐变填充块、网格线 `--color-line`、悬停显示精确值（mono 字体）。

## 3. 组件清单（`src/components/`，含规格要点）

| 组件                    | 规格要点                                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `TrendScoreGauge`       | 当日 DSTI 趋势评分：大数字（display/56）+ 30 日 Sparkline + Δ（signal 色）+ formulaVersion 角标（链到 /methodology）；文案统一用「趋势评分」，不用「指数」（所有者确认） |
| `TickerStrip`           | 页顶细条（32px，mono/12）：Top 分类指数 Δ 轮换；标注「batch updated」时间                                                                                                |
| `MetricCard`            | raised 底 + 1px line 边；标签（secondary/12）+ 值（mono/display）+ 子趋势 Sparkline                                                                                      |
| `EventCard`             | 重点事件：聚簇标题 + AI 要点首条 + 来源数徽标（`3 sources`）+ 分类 chip + Δ重要度                                                                                        |
| `CategoryTile`          | 分类入口：icon + nameZh/nameEn + 24h 计数（mono）+ mini heat bar（7 日强度）                                                                                             |
| `ArticleRow`            | 列表行：`时间(mono/12) · 标题 · 来源徽标(tier 色) · 分类 · 重要度分(mono) · AIBadge`；hover 仅亮背景 4%                                                                  |
| `SourceBadge`           | 来源名缩写 + tier 色点；tooltip 全名 + 分级说明                                                                                                                          |
| `AIBadge`               | 「AI · model · 时间」mono/11 chip；点击展开溯源（promptVersion / inputHash / 置信度）——产品原则 2 的 UI 化                                                               |
| `EditorBadge`           | 「人工 · 编辑/专家 · 姓名」mono/11 chip（signal-neutral 琥珀描边）；与 AIBadge 构成视觉对偶——Human Insight Layer 预留：MVP 用于简报编辑按语，Phase 2 文章 / 事件级激活   |
| `TagChip` / `FilterBar` | 标签 chip（accent 4% 底）；筛选条 = 下拉（分类/来源/时间）+ 排序 toggle（重要度/时间）                                                                                   |
| `SearchBar`             | ⌘K 唤起全局搜索（焦点态 accent 下划线，无大框）；结果分组（文章/简报/分类）                                                                                              |
| `EmptyState`            | 图标 + 一句话现状 + 下一步动作链接（诚实空态，禁止装饰插画堆砌）                                                                                                         |
| `Skeleton`              | 数据密度区骨架（列表行 / 指数卡），shimmer 禁用 → opacity 呼吸                                                                                                           |
| `ProseBrief`            | 简报正文的受限 Markdown 渲染（标题/列表/引用/链接白名单，无 HTML 注入面）                                                                                                |

## 4. 信息架构与路由树

```
zh-CN（默认，无前缀）                en-US（/en 镜像，词典 satisfies 对齐）
/                       Dashboard
/brief                  简报列表（按月归档）
/brief/[date]           简报详情
/articles               文章列表（分类/标签/来源/搜索/排序）
/articles/[id]          文章详情
/categories/[slug]      分类页（= articles 预过滤）
/tags/[slug]            标签页（同上）
/search?q=              搜索结果
/methodology            DSTI 方法论（透明页）
Phase 2 预留（不进导航）：/companies /research /trends
```

页首：`Logo · 分类横导航（7±2 项+更多） · SearchBar · 语言切换(zh/en)`；
页脚：生态导航（DigitalScopeLab / Blog / Diagram）+ 更新节奏声明 + 「指数仅供参考」固定声明。

## 5. 页面线框

### 5.1 Dashboard `/`

```
┌─ TickerStrip ──────────────────────────────────────────────────────── ┐
├───────────────────────────────────────────────────────────────────────┤
│ ┌───────────────────────┐ ┌──────────────┐ ┌──────────────┐          │
│ │  DSTI 评分 62.4  ▲ +3.1 │ │ AI 分类评分   │ │ Chips 分类评分 │  …×4–6   │
│ │  [30d sparkline]      │ │ 58.1 ▼ -0.8  │ │ 71.2 ▲ +5.4  │   Metric │
│ │  formula v1 →methodology│ [spark]     │ │ [spark]      │   Cards  │
│ └───────────────────────┘ └──────────────┘ └──────────────┘          │
├────────────────────────────────────────┬──────────────────────────────┤
│ 今日重点事件（Top 5，聚簇）            │ 分类入口                       │
│ ┌ 09:12 ───────────────── 3 sources ┐ │ ┌────┐┌────┐┌────┐          │
│ │ OpenAI 发布 …（事件标题）          │ │ │ AI ││芯片││安全│  …×10    │
│ │ ▸ AI 要点首条… [AI·glm·06:00]     │ │ │ 128││ 56 ││ 34 │  heat bar│
│ │ 分类chip · 重要度 87 · 原文 →      │ │ └────┘└────┘└────┘          │
│ └───────────────────────────────────┘ │                              │
│ ┌ … ┐ ┌ … ┐ …                        │ 最新 Daily Brief              │
├────────────────────────────────────────┴──────────────────────────────┤
│ 最新入库（ArticleRow ×10，重要度排序）「查看全部 →」                    │
│  09:41  标题标题标题标题        [TC·T1] [models]  87  [AI]            │
└───────────────────────────────────────────────────────────────────────┘
```

- 数据依赖：TrendSnapshot（今日+30d）、聚簇 Top（clusterKey 聚合 PUBLISHED）、Category 计数、Brief 列表 1 条、Article 分页 1 页。
- ISR 5 分钟 + Brief 发布链 revalidateTag。

### 5.2 Brief 详情 `/brief/[date]`（编辑化阅读）

```
┌ 720px 阅读列 ──────────────────────────────────────────┐
│ DIGITALSCOPE DAILY BRIEF   2026-09-07  (mono/13)        │
│ 今日全球科技情报 · 第 042 期            [H1, display]    │
│ 编辑按语 [人工·EditorBadge] ……                              │
│ ── 1. LEAD ── 当日主线                                   │
│    正文 Markdown（ProseBrief）                           │
│    └ 引用条目：标题 + 来源徽标 + 原文 →（articleRefs）   │
│ ── 2. CLUSTER ── 值得注意的三件事                        │
│    …（AI 起草章节均带 AIBadge）                          │
│ ── 5. READING LIST ── 深读清单（ArticleRow 精简版 ×5）   │
│ [上一期] [下一期] · 指数快照头部（当日 DSTI）             │
└──────────────────────────────────────────────────────────┘
```

### 5.3 Articles 列表 `/articles`

```
┌ 1440px ────────────────────────────────────────────────────────┐
│ 全部文章      筛选：[分类▾][来源▾][时间▾]   排序：(重要度|时间) │
├────────────────────────────────────────────┬───────────────────┤
│ ArticleRow × 30（分页 30/页）               │ 侧栏：热门标签     │
│  09:41 标题…      [TC·T1][business] 87 [AI] │ #llm (142)        │
│  09:12 标题…      [HN·T1][models]    81 [AI] │ #rust (98) …      │
│                                            │ 信源分级说明（T1/2/3）│
└────────────────────────────────────────────┴───────────────────┘
```

### 5.4 Article 详情 `/articles/[id]`

```
┌ 720px ─────────────────────────────────────────────────┐
│ [HN·T1] [models]  2026-09-07 09:12 UTC   语言: en      │
│ 标题（原文标题，H1）                                    │
│ ┌ AI 摘要卡 ──────────────────── [AI·glm-4.7·06:00] ▾ ┐│
│ │ 短摘要（2–3 句）                                     ││
│ │ • 要点 1（置信度 0.82）                              ││
│ │ • 要点 2 …          [展开溯源：prompt v / 输入指纹]   ││
│ └──────────────────────────────────────────────────────┘│
│ 实体：[OpenAI] [GPT-5] [llm]（Phase 2 可点，MVP 标签态） │
│ 标签：#llm #release        重要度 87（methodology →）   │
│ ┌─────────── 阅读原文 → source.com ───────────────┐    │
│ └（主按钮 accent；声明：摘要为 AI 生成，正文归源站）─┘    │
│ 同聚簇报道（clusterKey）：ArticleRow 精简 ×N            │
└──────────────────────────────────────────────────────────┘
```

### 5.5 `/methodology`

DSTI 四因子公式（Trend Score 定位声明：相对评分而非绝对指数）、权重表、formulaVersion 变更日志、基线校准说明、局限性声明、免责声明。静态页，双语。

### 5.6 Admin 模块（DigitalScope Admin 内，zh-CN 单语）

| 页面（admin-web `/intelligence/*`） | 要点                                                                 |
| ----------------------------------- | -------------------------------------------------------------------- |
| 总览                                | 昨日入库 / 富化 / 发布计数 + 今日 DSTI + Job 健康                    |
| 内容管理（审核队列）                | ENRICHED 列表 + 批量发布/拒绝/改分类/改标签 + 搜索过滤               |
| 分类 / 标签                         | 分类 CRUD（zh/en 必填）；标签合并                                    |
| 来源                                | 信源 CRUD + tier + 抓取配置 + lastStatus                             |
| 简报                                | 按日列表 → 草稿编辑器（章节拖排序 / Markdown / 引用条目）→ 发布/下线 |
| 任务                                | IngestJob 表 + 手动触发按钮                                          |

视觉上完全继承 DigitalScope Admin 现有外壳（不另起炉灶）。

## 6. 响应式策略

- **桌面优先**（≥1280：12 列完整形态）。1024–1279：MetricCard 3 列、事件 2 列。768–1023：单列 + 筛选折叠为顶栏 chips。<768：单列；TickerStrip 保留（终端感的移动延续）；表格降级为卡片列表；`⌘K` 搜索变为底部常驻搜索入口。
- 不做独立移动端信息架构（数据密度产品，移动端保证可用与可读即可）。

## 7. 双语与本地化细节

- 词典结构复刻 blog（zh schema / en `satisfies`）；日期 / 数字用 `Intl`（zh-CN / en-US）。
- 内容按 locale 过滤（DATABASE_DESIGN 查询层），无对应内容诚实空态 + 「切换语言查看」提示。
- AIBadge / Ticker 等数据型组件不翻译（mono 数据是通用语言）；标签 / 分类名用双语字段。

## 8. 可访问性验收

- 对比度：AA（正文 4.5:1；≥24px 数据 3:1）——色板按 §2.1 已校。
- 全键盘可达（⌘K 搜索、筛选、分页）；焦点环 2px accent。
- `prefers-reduced-motion`：动效清单全部关闭。
- 语义 landmarks（header/nav/main/footer）、ARIA 仅用于浮层与 Ticker（`aria-live=off`，可暂停）。
- 图表均有文本替代（表格态切换）。

## 9. 视觉验收清单（每个页面 M2/M3 出口检查）

- [ ] 首屏无装饰性大图 / 渐变横幅；数据先行。
- [ ] 所有 AI 内容旁有 AIBadge，可展开溯源。
- [ ] 所有趋势评分可点击跳方法论；无「孤立数字」。
- [ ] 列表行密度一致（无瀑布流卡片混排）。
- [ ] 空态诚实（计数 0 / 无数据说明），无占位假图。
- [ ] zh/en 逐页对应（词典 keys 一致性由编译期保证，文案人工核对）。
- [ ] 暗色主题下无纯黑死区 / 无低对比灰字（§8 对比度抽检）。
