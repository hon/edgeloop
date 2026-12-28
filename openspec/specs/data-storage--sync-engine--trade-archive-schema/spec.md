# data-storage--sync-engine--trade-archive-schema

## Purpose
定义交易归档表（trade_fills / trade_orders / trade_position_snapshots）的 DDL 契约，作为 ADR-005 本地交易数据归档的 PG 存储层落地。所有归档表统一以 `instrument_id UUID NOT NULL REFERENCES instruments(id)` 引用标的真相源，保证无冗余 exchange/instId 字段（依据 lesson-035）。

## Requirements

### Requirement: 交易归档表 DDL（trade_fills / trade_orders / trade_position_snapshots）

系统 SHALL 在 `src/data-storage/sync-engine/migrations/003-add-trade-archive.sql` 中以 `CREATE TABLE IF NOT EXISTS` 创建三张归档表，全部以 `instrument_id UUID NOT NULL REFERENCES instruments(id)` 引用统一标的真相源。

- `trade_fills`：含 `order_id`、`trade_id`、`side`、`pos_side`、`fill_px`、`fill_qty`、`fill_time`、`fee`、`fee_ccy`、`pnl`、`raw_json`、`synced_at`，并定义 `UNIQUE (instrument_id, trade_id)`。
- `trade_orders`：含 `order_id`、`side`、`pos_side`、`order_type`、`sz`、`px`、`fill_sz`、`avg_px`、`state`、`category`、`c_time`、`u_time`、`pnl`、`fill_fee`、`fill_fee_ccy`、`lever`、`raw_json`、`synced_at`，并定义 `UNIQUE (instrument_id, order_id)`。
- `trade_position_snapshots`：含 `instrument_id`、`pos_side`、`qty`、`avg_px`、`unrealized_pnl`、`snapshot_at`、`synced_at`。

三张表 SHALL 在 `002-instruments.sql` 之后创建（文件命名 `003-` 前缀保证顺序），其 `instrument_id` 外键 MUST 指向 `instruments(id)`。

#### Scenario: 三张表成功建表且 FK 引用 instruments

- **WHEN** 依序执行 `000-users.sql` → `001-init.sql` → `002-instruments.sql` → `003-add-trade-archive.sql`
- **THEN** PG 中存在 `trade_fills` / `trade_orders` / `trade_position_snapshots` 三张空表，且 `trade_fills.instrument_id` / `trade_orders.instrument_id` / `trade_position_snapshots.instrument_id` 的外键指向 `instruments(id)`

#### Scenario: 重复执行幂等

- **WHEN** 对已有三张表的数据库再次执行 `003-add-trade-archive.sql`
- **THEN** 不报错、表结构不变、已有数据不丢失

#### Scenario: FK 约束阻止悬空 instrument_id

- **WHEN** 尝试向 `trade_fills` 插入一条 `instrument_id` 在 `instruments` 中不存在的行
- **THEN** 插入被 PG 外键约束拒绝并报错

### Requirement: 归档表唯一约束保证幂等写入

`trade_fills` SHALL 定义 `UNIQUE (instrument_id, trade_id)`，`trade_orders` SHALL 定义 `UNIQUE (instrument_id, order_id)`，用于后续 Phase 2 的 `ON CONFLICT DO NOTHING` / `DO UPDATE` 幂等 upsert。

#### Scenario: 同 (instrument_id, trade_id) 重复插入被唯一约束拦截

- **WHEN** 向 `trade_fills` 插入两条 `instrument_id` 与 `trade_id` 均相同的行
- **THEN** 第二条插入因唯一约束失败（或经 `ON CONFLICT DO NOTHING` 被静默跳过），不产生重复行
