## Why

`DataSourcePlugin` 接口最初用于抹平各数据平台的格式差异，但在 `sync-engine`（将数据统一写入 DuckDB）引入后，格式化矛盾已在写入 DuckDB 时解决。`DataSourcePlugin` 退化为打标签的包装层，且造成 `sync-engine` 反向依赖 `market-interface/plugins/` 的架构循环。需重构数据管道，消除冗余抽象层，建立清晰的单向数据流：**sync-engine → DuckDB → LocalDataStore → Consumer**。

## What Changes

- **新增** `LocalDataStore` — 统一本地 DuckDB 读取服务，取代 `LocalDataSourcePlugin`
- **新增** `OkxAdapter` / `TickFlowAdapter` — sync-engine 独立适配器，直连 HTTP API，不再依赖 `OkxPlugin` / `TickFlowPlugin`
- **新增** `schema.ts` — DuckDB 表结构的唯一权威定义，`DuckDBWriter` 和 `LocalDataStore` 共享
- **新增** `proxy.ts` — 从 `cli.ts` 提取代理 fetch 逻辑为独立模块
- **移除** `DataSourcePlugin` 接口及 `Registry`（market-interface/data/）
- **移除** `OkxPlugin` 包（代码迁至 sync-engine/sources/okx/）— **BREAKING**
- **移除** `TickFlowPlugin` 包（代码迁至 sync-engine/sources/tickflow/）— **BREAKING**
- **移除** `LocalDataSourcePlugin` / `LocalDb`（逻辑吸收进 `LocalDataStore`）— **BREAKING**
- **修改** Scanner 消费者 → 直接注入 `LocalDataStore`，不再通过 `DataSourcePlugin` — **BREAKING**

## Capabilities

### New Capabilities
- `local-data-store`: 统一 DuckDB 本地数据读取服务，支持 `query`/`batch`/`getAvailableSymbols`/`getSyncStatus`
- `sync-engine-adapters`: sync-engine 独立适配器（`OkxAdapter`、`TickFlowAdapter`），直连 HTTP API，不依赖 DataSourcePlugin
- `schema-centralization`: DuckDB 表结构集中管理，`DuckDBWriter` 和 `LocalDataStore` 引用同一份 schema 定义

### Modified Capabilities
- `data-storage--sync-engine--auto-sync`: SyncManager 注册的 Source 工厂改为新 adapter（`OkxSource` → `OkxAdapter`），代理 fetch 逻辑提取为独立模块
- `data-storage--sync-engine--local-sync`: 本地数据查询路径从 `LocalDataSourcePlugin` 迁移到 `LocalDataStore`
- `strategy-signal--scanner--scan-progress`: Scanner 的 `performScan`/`performScanStreamed` 参数从 `DataSourcePlugin` 改为 `LocalDataStore`

## Impact

| 范围 | 影响 |
|------|------|
| `@hon/trading-agents/market-data` | 新增 `LocalDataStore`，移除 `DataSourcePlugin`、`Registry`、`retry`、`reconnection` |
| `@hon/trading-agents/market-data-okx-plugin` | **移除整个包**（代码迁至 sync-engine） |
| `@hon/trading-agents/market-data-tickflow-plugin` | **移除整个包**（代码迁至 sync-engine） |
| `@hon/trading-agents/market-data-local` | **移除整个包**（逻辑吸收进 LocalDataStore） |
| `@hon/trading-agents/market-data-sync` | 新增 adapter、proxy.ts、schema.ts；移除旧 source |
| `strategy-signal/scanner` | 参数类型 `DataSourcePlugin` → `LocalDataStore`，移除 `fetchWithRetry` |
| `architecture-overview.md` | 需同步更新目录结构和依赖规则 |
