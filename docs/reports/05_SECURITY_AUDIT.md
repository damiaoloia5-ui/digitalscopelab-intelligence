# 安全审计报告（Final Audit 5/6 · 2026-09-07）

> Mimosa 独立扫描结论（每里程碑后完整补跑）：**0 findings · 0 受影响依赖包**
> （scanIds：scan-2026-09-06T23-34-06、scan-2026-09-07T00-06-51、
> scan-2026-09-07T01-46-28 + M6 终审一次）。本报告为人工设计面复核。

## 1. 出站请求（SSRF）

`safeFetchText` 全部出站抓取经守卫：仅 http/https；仅 80/443；请求前 DNS
解析并逐地址拒绝环回/私网/保留/链路本地/CGNAT（v4+v6，含 IPv4-mapped）；
重定向手动跟随 ≤3 跳且逐跳复验；响应体上限 + 超时。单测覆盖 9 例
（含重定向跳 169.254.169.254 拦截）。Mimosa 出站约束（协议/host 校验）全项落地。

## 2. 数据库

全部查询走 Prisma（参数绑定）。唯一 raw 场景 = FULLTEXT 检索，用户输入仅经
`$queryRaw` 标签模板参数绑定，列名/模式为静态白名单（Mimosa SQL 约束落地）。
最小权限三账户（server DML / web SELECT-only / backup）；web 字段级白名单
（contentExtract 永不出现在 web 契约——版权红线兼数据最小化）。

## 3. 鉴权链

- 管理面：api-server requireAdmin（platform 唯一身份体系）→ intelligence-server
  X-Service-Token（timing-safe，sha256 定长化比较）；无 token 401（实测）。
- 发布链 webhook：HMAC-SHA256 + ±5min 时间窗防重放（有效 200 / 篡改 401 实测）。
- 公开端零登录（游客模式），无用户表。
- 生产启动守卫：密钥为默认值直接启动失败（env 守卫）。

## 4. 输入验证与注入面

- 全部 API 入口 zod 校验（搜索 q≤100、分页≤100、brief/insight 请求体、
  job kind 枚举）。
- Markdown 渲染白名单子集（无原始 HTML；链接仅 http(s) + nofollow）；
  React 文本节点转义，无 innerHTML。
- CSP 由 Nginx/响应头承担：X-Content-Type-Options / X-Frame-Options DENY /
  Referrer-Policy（next.config 已设）。

## 5. 限流

- 应用层：/api/search 30 req/min/IP（滑动窗口，429+Retry-After）。
- 边缘层：Nginx limit_req zone（配置示例随仓）。
- 管理面继承 api-server 限流（platform）。

## 6. 密钥管理

全部 env 注入；.env.example 无可用凭据字面量（Mimosa 生成期约束执行，
测试替身密钥经环境变量注入）；.gitignore 覆盖 .env*；密钥永不进前端 bundle
（web 仅只读库凭据 + revalidate secret）。

## 7. AI 面

AiProvider 输出强制 zod 校验（≤2 重试后 FAILED 留痕）；成本/预算护栏；
无 AI 配置时诚实降级不伪造；AI/人工内容 UI 严格分层标注。

## 遗留与建议

1. 生产启用 HSTS + 严格 CSP（Nginx 层，上线时配置）。
2. server 3200 端口确保仅监听内网（PM2 env + Nginx 不暴露）。
3. 上线前跑一次生产配置的 Mimosa 完整审计 + 生态 smoke。
