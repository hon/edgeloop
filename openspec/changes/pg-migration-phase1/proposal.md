## Why

Phase 0 已验证 PG schema 与 DuckDB 在 SQL 语法、数值精度、查询性能上兼容。现在需要实现写入端基础设施，使 sync-engine 能将数据写入 PostgreSQL + TimescaleDB而非仅 DuckDB，实现双写并行的过渡架构。

## What Changes

- **新增** `DbWriter` 接口（`sync-engine/src/sink/types.ts`）— 抽象 7 张表的写入契约
- **新增** `PgWriter` 类（`sync-engine/src/sink/pg-writer.ts`）— 基于 postgres.js 的批量写入器
- **适配** `DuckDBWriter` 实现 `DbWriter` 接口 — 不改变现有写入行为
- **修改** `SyncManager` 构造函数 — 接受 `DbWriter` 而非具体类
- **修改** `cli.ts` — 根据 `DB_KIND` 环境变量选择 writer
- **新增** `postgres` 依赖到 sync-engine/package.json
- **BREAKING**: `SyncManager` 构造函数签名变更（`new DuckDBWriter(dbPath)` → 注入 `DbWriter`）

## Capabilities

### New Capabilities
- `pg-writer`: PgWriter 批量写入器，支持 INSERT ... ON CONFLICT DO NOTHING，7 张表全覆盖
- `db-writer-interface`: DbWriter 抽象接口，统一 DuckDB/PG 写入端

### Modified Capabilities
- `data-storage--sync-engine--db-migration`: 新增 PgWriter 实现和 DB_KIND 路由逻辑

## Impact

- **sync-engine/package.json**: 新增 `postgres` 依赖
- **sync-engine/src/sink/**: 新增 `types.ts`、`pg-writer.ts`
- **sync-engine/src/sync-manager.ts**: 构造函数注入
- **sync-engine/src/cli.ts**: 环境变量路由
- **现有数据**: DuckDB 路径完整保留（`DB_KIND=duckdb` 时）
- **测试**: db-writer.test.ts 需兼容两个实现，sync-manager.test.ts mock 更新
