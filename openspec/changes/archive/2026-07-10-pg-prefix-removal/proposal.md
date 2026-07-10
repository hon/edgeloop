## Why

DuckDB 双后端时代（Phase 1.5 之前），系统同时有 DuckDB 和 PostgreSQL 两个数据库实现，因此用 `Pg` 前缀区分（`PgWriter` vs `DuckDBWriter`、`PgDataStore` vs `LocalDataStore`）。PG 迁移完成后 DuckDB 端已全部删除，`Pg` 前缀成为历史债务——没有任何歧义需要区分，纯属多余。

## What Changes

- **Rust**: `PgOrderStore` → `OrderStore`，`src/trading-engine/core/src/pg/` 目录 → `src/trading-engine/core/src/store/`
- **TS**: `PgWriter` → `Writer`（sync-engine），`PgDataStore` → `DataStore`（market-interface）
- **TS**: `isPgWriter()` → `isDbWriter()`，`getPgSql()` → `getDbSql()`（orchestrator）
- 所有 import/export 同步更新

## Capabilities

### New Capabilities

（无新能力，纯重命名重构）

### Modified Capabilities

（无 spec-level 行为变更，仅命名清理）

## Impact

- Rust: 约 10 个文件（OrdersStore, IdempotencyStore, lib.rs, mod.rs, engine, tests, server）
- TS: 约 15 个文件（PgWriter, PgDataStore, 测试文件, orchestrator db.ts, imports）
- 目录移动: `src/trading-engine/core/src/pg/` → `src/trading-engine/core/src/store/`
- 无行为变更：类名/函数名/模块名是唯一切换点
