# Proposal

## Why

全仓 `pnpm -r --no-bail test` 目前有 4 处既有失败、1 处「无测试文件」失败，均为测试/契约漂移或时间依赖，属于陈旧红灯而非未知 Bug——把测试门禁染红，掩盖真实回归：

| 位置 | 失败现象 | 根因（已定位） |
|------|---------|---------------|
| `services/scanner` `scanner-service.test.ts` | evidence 键为 `undefined` | 测试 mock 仍用旧字段 `ruleId`，`706a6db` 已把信号字段拆为 `factorId` |
| `ai-orchestrator` `routes/admin.test.ts`（4 个） | `/sync/run` 500、`/sync/health` 503 | mock 仍导 DuckDB 时代 `DuckDBWriter`，缺 `Writer` → `new Writer()` 抛错；health 测试断言旧响应字段 `duckdb` 且未注入 db |
| `ai-orchestrator` `routes/market.test.ts`（1 个） | 返回多出 `name` 字段 | `feb1cdc` 起 A 股 symbols 返回 `name`（scanner nameMap 依赖），测试与 spec 未跟随 |
| `strategy-runner` `market-structure-v2.test.ts`（1 个） | evidence 缺「全量分析」文案 | `e466c9b` 有意改为「无 CHoCH 保守返回震荡区间」，测试未更新 |
| `services/live-trading` `live-trading-service.test.ts`（1 个） | 盘中运行即失败 | 测试依赖真实时钟判断 A 股交易时段 |
| `shared/auth` | `pnpm test` 失败：No test files found | 该包无测试文件但 vitest 默认不允许空套件 |

同时上一轮安全扫描留有 2 项既有 MEDIUM，均属低改动高收益的清理：

1. **硬编码数据库凭据回退** — `orchestrator/server`（`routes/admin.ts` 3 处、`index.ts` 1 处）、`sync-engine` CLI、`strategy-runner` server 均以 `process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/edgeloop'` 回退，生产漏配 `DATABASE_URL` 会静默连接本地默认库并带上源码里的明文密码。
2. **错误详情回传客户端** — `routes/market.ts` 的 500 响应把 `err.message` 原文返回调用方，可能泄露数据库主机/内部信息。

## What Changes

- 将 4 个陈旧测试更新到当前契约（`factorId`、`Writer` mock 与 health 响应字段、symbols 含 `name`、v2 fallback 文案）；用 `vi.useFakeTimers` 固定 live-trading 时段测试的时钟。
- `shared/auth` vitest 配置 `passWithNoTests: true`。
- 移除全部运行时代码里的 `DATABASE_URL` 明文回退：
  - orchestrator 启动时缺 `DATABASE_URL` 抛错（fail fast）；
  - orchestrator admin 同步路由缺 `DATABASE_URL` 时返回 500 明确错误（不落默认凭据）；
  - sync-engine CLI 缺 `DATABASE_URL` 抛错退出；
  - strategy-runner server 缺 `DATABASE_URL` 时跳过 DataStore 初始化并 warn（`/api/one-shot` 不可用，其余路由可用）。
- `routes/market.ts` 500 响应改为通用文案，原始错误仅服务端 `console.error` 记录；保留 `ECONNREFUSED`/`ENOTFOUND` 两类可读的启动提示。
- 同步过期的 `ai-orchestrator--server--market-symbols` spec（`name` 字段、`stock_info` 查询、通用 500 文案），新增 `global--database-url-config` 规范。
- 顺带把 `scanner-service.ts` 的 `(s: any)` 换成 `SignalAssessment` 类型（取消 `any`）。

## Capabilities

### New Capabilities

- `global--database-url-config`: 规定所有运行时服务从 `DATABASE_URL` 读取数据库连接串、禁止源码内硬编码含凭据回退，以及缺失时各服务的失败行为。

### Modified Capabilities

- `ai-orchestrator--server--market-symbols`: 成功响应含可选 `name` 字段、A 股查询改为 `stock_info` 表来源、500 响应返回通用文案不泄露内部错误。

## Impact

| 文件 | 变更类型 |
|------|---------|
| `src/services/scanner/server/scanner-service.test.ts` | 信号 mock 改用 `factorId` 契约 |
| `src/services/scanner/server/scanner-service.ts` | `(s: any)` → `SignalAssessment` |
| `src/ai-orchestrator/server/src/routes/admin.test.ts` | mock 补 `Writer`、health 测试对齐新字段并注入 db、sync 测试提供 `DATABASE_URL` |
| `src/ai-orchestrator/server/src/routes/admin.ts` | 移除 3 处 `DATABASE_URL` 明文回退（缺失即报错） |
| `src/ai-orchestrator/server/src/index.ts` | 移除 `DATABASE_URL` 明文回退（启动 fail fast） |
| `src/ai-orchestrator/server/src/routes/market.ts` | 500 通用错误文案 + 服务端日志 |
| `src/ai-orchestrator/server/src/routes/market.test.ts` | 断言 `name` 透传 + 500 通用文案 |
| `src/data-storage/sync-engine/src/cli.ts` | 移除 `DATABASE_URL` 明文回退 |
| `src/strategy-signal/strategy-runner/src/server/index.ts` | 移除 `DATABASE_URL` 明文回退（缺失降级为无 DataStore） |
| `src/strategy-signal/strategy-runner/src/rules/builtin/market-structure-v2.test.ts` | 断言改为无 CHoCH 保守返回震荡区间 |
| `src/services/live-trading/server/live-trading-service.test.ts` | `vi.useFakeTimers` 固定时钟 |
| `src/shared/auth/vitest.config.ts` | `passWithNoTests: true` |

无依赖变更、无 lockfile 变更。不在范围内：真实数据库/服务重启、其他治理债（`apps/*/server` 跨层依赖、`shared/auth` fastify devDependency 等）。
