## Context

当前 `apps/scanner/server` 直接依赖 `@hon/edgeloop/market-data`（`market-interface/data` 包），仅用于调用 `PgDataStore.getAvailableSymbols({ source })`——查询某个数据源下所有可用标的。

根据项目依赖规则（`knowledge/INDEX.md`）：
```
apps → ai-orchestrator → strategy-signal → trading-engine → market-interface
```
`apps` 层必须通过 `ai-orchestrator` 访问下层能力，不得直接引用 `market-interface`。

关键约束：
- Scanner 的 scan、scan-all、stream 等核心业务逻辑已通过 Strategy Runner HTTP API 完成，不依赖 `PgDataStore`
- `PgDataStore` 仅用于 `getAvailableSymbols()` 一个函数调用
- ai-orchestrator 已有 PostgreSQL 连接（通过 `PgWriter`/`sql`），具备直接查询 `kline_crypto`/`kline_a` 表的能力
- 影响模块：`src/ai-orchestrator/server/`（新增路由）、`src/apps/scanner/server/`（修改路由）

## Goals / Non-Goals

**Goals：**
- 移除 `apps/scanner` 对 `@hon/edgeloop/market-data` 的编译时依赖
- ai-orchestrator 暴露 `GET /api/v1/market/symbols` 端点，返回指定数据源下的可用标的列表
- Scanner 通过 HTTP 调用 orchestrator client 获取标的列表，替换直接 `PgDataStore` 调用
- 完整的测试覆盖（orchestrator 新路由测试 + scanner client 测试）

**Non-Goals：**
- 不改变 Scanner 核心扫描业务逻辑（scan/scan-all/stream 的请求/响应格式不变）
- 不涉及 Schema/DB 变更
- 不涉及部署拓扑变更
- 不重写 `getAvailableSymbols` 的 SQL 查询逻辑（仅从本地调用改为 HTTP 代理）

## Decisions

### 决策 1：Orchestrator 新增路由 vs. 在 Orchestrator 中注册 PgDataStore

| 方案 | 说明 | 评估 |
|------|------|------|
| **方案 A（选）**：新增路由直接查询 PG 表 | 在 orchestrator 路由中直接用 `sql` 查询 `kline_crypto`/`kline_a` 表，返回标的列表 | ✅ 轻量，无需额外依赖；orchestrator 已有 PG 连接 |
| 方案 B：在 orchestrator 中初始化 PgDataStore 实例 | import `PgDataStore` 并在路由中调用 `getAvailableSymbols()` | ❌ 引入不必要的大依赖，且 `PgDataStore` 是 market-interface 层的实现 |

**选择方案 A**：直接在 orchestrator 路由中用 SQL 查询，保持轻量级。新建 `src/ai-orchestrator/server/src/routes/market.ts`。

### 决策 2：Scanner 侧 HTTP client 放在哪里

| 方案 | 说明 |
|------|------|
| **方案 A（选）**：在 `apps/scanner/server/src/` 下新建 `orchestrator-client.ts` | 与现有 `scanner-client.ts`（虽然命名相似但职责不同）同层，保持架构清晰 |
| 方案 B：放在 `apps/scanner/server/src/clients/` 目录 | 可接受，但当前 scanner 无 clients 目录，过度设计 |

**选择方案 A**：新建 `orchestrator-client.ts`，导出一个 `getAvailableSymbols()` 函数。

### 决策 3：错误处理策略

Orchestrator 新路由使用与现有路由一致的错误处理模式：
- 数据库查询失败 → 返回 `500 { error, message }`
- 缺少 `source` 参数 → 返回 `400 { error, message }`
- Scanner client 侧：orchestrator 不可达或返回错误 → 抛出可识别异常，由 scanner 现有错误处理中间件捕获

### 决策 4：测试策略

- Orchestrator `GET /api/v1/market/symbols`：单元测试 + SQL mock（使用 `pglite` 或 mock `sql` 对象）
- Scanner `orchestrator-client.ts`：使用 `fetch` mock（`vi.fn()`）测试 HTTP 调用逻辑
- 不需要集成测试（端点行为通过 orchestrator 测试覆盖）

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| Orchestrator 的 `source` 参数格式与 `PgDataStore.getAvailableSymbols()` 不一致 | 直接复用已有的 SQL 查询逻辑（`queryCrypto`/`queryAKline` 中的 exchange 过滤条件），保持语义一致 |
| Scanner 启动时若 orchestrator 不可达，全量扫描路由会报错 | 这是正确的行为——依赖不可用时应该报错，而非静默返回空。与当前直接 DB 访问的失败模式一致 |
| SQL 查询逻辑在 orchestrator 中重复（已有 PgDataStore 实现）| 当前仅复制最简查询（SELECT DISTINCT exchange, symbol FROM kline_crypto WHERE exchange = ${source}），不做完整的数据访问层抽象 |

## Open Questions

- 是否需要为 `GET /api/v1/market/symbols` 添加认证？鉴于当前 orchestrator 的扫描路由（`/api/v1/scan`）也无认证，暂不加，保持一致性
- 是否需要缓存？标的列表变化频率极低（天级），但当前不做缓存——若后续有性能问题再引入

## Implementation Plan

详见 [tasks.md](./tasks.md)。
