## Why

Phase 0-2 验证了 PG schema 兼容性、实现了双写双读、Scanner 适配完成。Phase 3 是最后一步：将历史数据从 DuckDB 迁移到 PG，然后清理 DuckDB 相关代码，完成存储层统一。

## What Changes

- **新增** `scripts/migrate-duckdb-to-pg.ts` — 7 张表全量迁移脚本
- **移除** `duckdb` 依赖 — 从 `sync-engine/package.json` 和根 `pnpm.onlyBuiltDependencies` 中移除
- **移除** `DuckDBWriter` — 删除 `db-writer.ts` 及相关引用
- **移除** `LocalDataStore` — 删除 `local-store.ts`，Scanner 只使用 PgDataStore
- **清理** `DB_KIND` 路由 — 简化为仅 PG 模式
- **更新** 架构文档 — ADR-001 → ADR-004，反映存储层变更
- **BREAKING**: DuckDB 不再可用，所有数据访问必须通过 PG

## Capabilities

### Modified Capabilities
- `market-interface--local-data-store`: 移除 LocalDataStore，统一到 PgDataStore
- `data-storage--sync-engine--db-migration`: 移除 DuckDBWriter 和 DB_KIND 路由

## Impact

- 移除 `duckdb` npm 包（减少构建时间）
- Docker 成为开发环境必需依赖
- 所有测试需 PG 可用（或 mock）
- Scanner/orchestrator 启动必须 PG 就绪
