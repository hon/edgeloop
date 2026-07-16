## Why

交易数据归档（ADR-005）需要在 PostgreSQL 中创建 `trade_fills` / `trade_orders` / `trade_position_snapshots` 三张归档表，作为 OKX fills/orders 本地持久化的落库目标（Phase 1）。

同时发现现有迁移机制存在结构性缺陷：`db:migrate` 脚本与 `Writer.initialize()` 都**硬编码只执行 `001-init.sql`**，导致已存在的 `002-instruments.sql`（`instruments` 真相源表）实际从未被自动执行——一旦 `db:reset` 后重新建库，`instruments` 表将丢失。Phase 1 新建的 `003-add-trade-archive.sql` 依赖 `instruments(id)` 外键，因此必须先把迁移机制修复为「按序扫描 migrations 目录」，否则 002/003 都无法可靠生效。

## What Changes

- 新增 `src/data-storage/sync-engine/migrations/003-add-trade-archive.sql`，创建三张归档表：
  - `trade_fills`（`instrument_id UUID FK → instruments(id)`，`UNIQUE (instrument_id, trade_id)`）
  - `trade_orders`（`instrument_id UUID FK → instruments(id)`，`UNIQUE (instrument_id, order_id)`）
  - `trade_position_snapshots`（`instrument_id UUID FK → instruments(id)`，可选扩展表）
- 修复迁移执行机制：
  - `db:migrate` 脚本改为按文件名排序依次执行 `migrations/` 目录下所有 `.sql`
  - `Writer.initialize()` 同步改为扫描 `migrations/` 目录、按文件名排序依次执行（替代硬编码 `001-init.sql`）
- 三张表 DDL 严格遵循 ADR-005 + lesson-035：以 `instrument_id UUID FK → instruments(id)` 引用统一真相源，`UNIQUE (instrument_id, ...)` 保证幂等与跨平台隔离。

## Capabilities

### New Capabilities
- `data-storage--sync-engine--trade-archive-schema`: 交易归档表 DDL（trade_fills / trade_orders / trade_position_snapshots）及其迁移顺序约束（须在 002-instruments 之后建表）。

### Modified Capabilities
- `data-storage--sync-engine--schema-centralization`: 迁移执行机制从「硬编码单文件」变更为「按序扫描 migrations 目录」，影响所有新建表的自动生效路径。

## Impact

- 文件：`src/data-storage/sync-engine/migrations/003-add-trade-archive.sql`（新增）、`src/data-storage/sync-engine/src/sink/writer.ts`（`initialize()` 改造）、`package.json`（`db:migrate` 脚本改造）
- 数据库：PG 新增 3 张空表；`instruments` 表在 reset 后能被自动重建
- 依赖：无新增依赖（`node:fs` / `node:path` 已 import）
- 兼容：DDL 全部 `CREATE TABLE IF NOT EXISTS`，幂等可重跑；现有 001/002 数据不受影响
