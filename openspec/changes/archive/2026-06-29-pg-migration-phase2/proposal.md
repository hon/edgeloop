## Why

Phase 1 实现了写入端（PgWriter），数据已能写入 PostgreSQL。Phase 2 实现读取端（PgDataStore），使 Scanner、Orchestrator 等消费者能从 PG 读取数据，完成读写全链路切换。

## What Changes

- **新增** `PgDataStore` 类（`market-interface/data/src/pg-store.ts`）— 基于 postgres.js 的查询层
- **适配** Scanner 注入 `PgDataStore` — 通过 `DB_KIND` 环境变量切换
- **修改** Scanner routes SQL 方言 — DuckDB `$1` 参数 → postgres.js 模板字符串
- **修改** Orchestrator 健康检查 — DuckDB `SELECT 1` → PG `SELECT 1`
- **前端类型** — 更新 `MarketDataEvent` 等类型以适配 PG 查询结果
- **测试** — 更新 mock 和集成测试

## Capabilities

### New Capabilities
- `pg-data-store`: PG 端数据查询层，提供 query/batch/getAvailableSymbols/getSyncStatus

### Modified Capabilities
- `market-interface--local-data-store`: LocalDataStore 与 PgDataStore 共用接口，通过 DB_KIND 切换

## Impact

- **market-interface/data/package.json**: 新增 `postgres` 依赖
- **market-interface/data/src/pg-store.ts**: PgDataStore 实现
- **strategy-signal/scanner/**: 注入 + SQL 方言适配
- **ai-orchestrator/server/**: 健康检查适配
- **测试**: scanner 测试 mock 更新
