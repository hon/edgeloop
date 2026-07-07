---
topic: "service-granularity"
gotcha: "每个功能 ≠ 独立进程。在 services/ 下新建目录前必须过三问：独立扩缩容/独立部署节奏/进程级故障隔离。三问皆否时归入已有聚合服务，禁止 nanoservice 反模式。"
related_skills: ["arch-guardian", "knowledge-curator"]
domain: "architecture"
lesson_number: 33
created: 2026-07-07
updated: 2026-07-07
---

# 服务粒度判定：聚合优先，拆分按需

## 上下文

2026-07-07 完成 `consolidate-strategies-into-trading-service` 变更：

- 删除 `src/services/strategies/` 独立 Fastify 进程（139 行 CRUD wrapper）
- 新建 `src/services/trading/` 聚合服务
- strategies 路由从 `app.get('/api/strategies', ...)` 改为 Fastify plugin：`app.register(strategiesRoutes, { prefix: '/api' })`
- 端口 3003 不变，环境变量 `STRATEGIES_PORT` → `TRADING_PORT`

## 问题/现象

把"每个功能"等同于"每个服务"导致的隐性成本：

| 成本 | 表现 |
|------|------|
| **运维税** | 每新服务 = 新端口 + 新部署单元 + 新监控。strategies 的 139 行代码被约 200 行构建链包围 |
| **迁移摩擦** | 服务端口/部署名上线即成为外部契约 |
| **认知负担** | 仓库 `src/services/` 目录每多一个，新人需多学一个心智模型 |

## 根因

缺乏显式的服务粒度判定标准。如果"一个功能一个服务"惯性继续，`trade-journal`、`premarket-scoring` 会各自变成 nanoservice。

## 解决方案

### 三问判定法

新建 `src/services/{name}/` 前回答：

| 判定条件 | 是 → | 否 → |
|---------|------|------|
| 需要**独立扩缩容**？（QPS 数量级差异） | 独立服务 | 继续 |
| 需要**独立部署节奏**？（发版周期不同） | 独立服务 | 继续 |
| 需要**进程级故障隔离**？（挂掉不影响其他） | 独立服务 | **归入聚合服务** |

**三问皆否时禁止新建独立服务**。

### 实操

| 服务 | 进程模型 | 理由 |
|------|---------|------|
| `scanner/` | 独立 | 重型（11+ 文件 + 规则引擎 + SSE），需要扩缩容 |
| `trading/` | 独立（聚合） | 承载 strategies、journal、premarket 等轻量路由 |
| `live-trading/` | 独立（候选） | 性能 + 安全双重，必须隔离 |

### 路由模块标准模式

```ts
// trading/server/strategies.ts — Fastify plugin
export default async function strategiesRoutes(app: FastifyInstance, opts: StrategiesRoutesOpts) {
  const { sql, defaultUserId } = opts
  app.get('/strategies', async () => { /* ... */ }) // 不带 /api prefix
}

// trading/server/index.ts — 入口
await app.register(strategiesRoutes, { prefix: '/api', sql, defaultUserId })
```

## 经验教训

1. **规则要可执行**："三问判定" > "每服务一进程"
2. **nanoservice 是温水煮青蛙**：1 个 139 行服务看着合理，3 个 100 行才暴露运维税
3. **聚合优先**：拆比合容易得多
4. **prefix 集中管理**：Fastify plugin 让端点前缀在入口统一，模块只关心相对路径
5. **DB 连接注入**：多个路由模块共享一个连接池，避免膨胀

## 关联

- AGENTS.md "服务粒度规则"
- `architecture-overview.md` §2.2 服务粒度判定
- `consolidate-strategies-into-trading-service` 变更 artifacts
- lesson-020：arch 分层违规修复（arch-guardian 可扩展覆盖粒度扫描）
