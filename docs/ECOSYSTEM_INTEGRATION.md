# DigitalScope Intelligence — 生态融合契约（M5）

> 状态：**Intelligence 侧全部就绪**（2026-09-07）。Blog / Diagram / DevPrompt /
> Tools 各仓的接入由其仓按自身排期实施——跨仓只走 HTTP + JSON 契约
> （生态规则 8），本仓不跨仓 import。

Information → Knowledge → Development → Tools 的融合链路：

```
信号(Brief) ──related──▶ Blog 文章关联情报
     │
     ├──graph/export──▶ Diagram 图数据源（架构图 / 产业链图）
     │
     ├──devprompt─────▶ 开发提示词（模板化，非 AI）
     │
     └──tools─────────▶ 生态工具推荐（配置驱动，未上线不渲染）
```

## 1. Blog 关联（GET /api/related）

用途：Blog 文章页自动关联相关情报（如《AI Agent 开发实践》→ AI Agent 趋势信号）。

```
GET https://intelligence.digitalscopelab.com/api/related?q=AI+Agent&limit=5
Cache-Control: public, max-age=300
```

```jsonc
{
  "query": "AI Agent",
  "signals": [
    {
      "id": 42,
      "title": "…",
      "url": "https://intelligence…/signals/42",
      "summaryShort": "…|null",
      "publishedAt": "ISO8601",
      "score": 0.86,
    },
  ],
  "entities": [{ "id": 7, "name": "OpenAI", "type": "COMPANY" }],
}
```

Blog 侧建议：构建期（或 SSG 数据获取期）以文章 slug/tags 作 `q` 调用，
渲染「相关情报」区块；失败静默隐藏（不阻塞文章页）。空结果诚实不渲染。

## 2. Diagram 关联（GET /api/graph/export）

用途：从科技事件/实体网络生成技术架构图、产业链图、关系图的数据源。

```
GET https://intelligence.digitalscopelab.com/api/graph/export
→ { "format": "dsl-intelligence/graph-export@1",
    "nodes": [{ "id": 1, "name": "OpenAI", "type": "COMPANY" }],
    "edges": [{ "from": 1, "to": 2, "kind": "develops" }] }
```

Diagram 侧建议：nodes→节点、edges.kind→边样式（develops 实线 / competes
虚线 / based_on 箭头等），作为「导入数据源」之一接入编辑器。

## 3. DevPrompt 关联（GET /api/devprompt/[id]）

用途：新闻事件 → 开发提示词（如新模型发布 → 开发实践提示）。

```
GET /api/devprompt/42            → JSON { id, url, prompt }
GET /api/devprompt/42?format=text&lang=en → 纯文本
```

提示词由信号元数据（标题/来源/标签/实体）**模板化生成，非 AI 撰写**，
输出内含该声明——诚实可溯源。Brief 详情页已内嵌该面板。

## 4. Tools 关联（配置驱动）

`apps/web/src/config/ecosystem-tools.ts`：`CATEGORY_TOOLS` 按分类 slug 登记
生态工具（上线后在 Main 产品矩阵登记 ServiceItem，并在此填入真实链接）。
**空配置 = 整区隐藏**（生态规则 12：未上线不出现假入口）。

## 接入状态

| 契约               | Intelligence 侧                | 对端仓状态                          |
| ------------------ | ------------------------------ | ----------------------------------- |
| /api/related       | ✅ 上线（本仓）                | Blog 接入待 blog 仓排期             |
| /api/graph/export  | ✅ 上线（本仓）                | Diagram 导入待 platform 仓排期      |
| /api/devprompt/:id | ✅ 上线（含 Brief 页内嵌面板） | prompt.digitalscopelab.com 预留联动 |
| Tools 推荐         | ✅ 钩子就绪（空配置隐藏）      | 待 tools 产品上线后登记             |
