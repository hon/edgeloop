## Why

当前标的相关数据分散存储：crypto 用 `(exchange, symbol)` 标识，A 股用 `(instrument_id, data_source)` 标识，且没有任何标的元数据表。即将建设的盘前检查（pretrade checks）、交易记录（trading journal）以及未来的更多场景（风控、仓位管理）都需要引用具体标的。让多个模块各自维护标的标识会形成散落的数据孤岛，需要一个统一的 `instruments` 表作为标的真相源。

## What Changes

- 新增 `instruments` 表（UUID PK，含 exchange、symbol、market_type、instrument_type、name、status、metadata 等字段）
- 迁移 SQL 增加 `002-instruments.sql`（幂等建表）
- 更新 `SCHEMA_SQL` + 导出列名常量
- `DbWriter` 接口增加 `insertInstruments()` 方法
- `PgWriter` 实现 `insertInstruments()`
- 更新 schema 解析测试、PgWriter 测试
- **不做**：存量 K 线表不加 FK，不迁移现有数据

## Capabilities

### New Capabilities

- `data-storage--sync-engine--instruments`: 标的元数据统一管理表（`instruments`），包含标的的交易所、代码、市场类型、合约类型、状态等元信息

### Modified Capabilities

- `data-storage--sync-engine--schema-centralization`: SCHEMA_SQL 增加 `instruments` 表定义，parseExpectedSchema 覆盖新表

## Impact

- `src/data-storage/sync-engine/src/sink/schema.ts` — 增加 `INSTRUMENTS_COLUMNS`、`InstrumentsRow` 类型、SCHEMA_SQL 追加建表语句
- `src/data-storage/sync-engine/src/sink/types.ts` — `DbWriter` 接口增加 `insertInstruments()` 方法
- `src/data-storage/sync-engine/src/sink/pg-writer.ts` — 实现 `insertInstruments()` 批量写入
- `src/data-storage/sync-engine/migrations/001-init.sql` → 新增 `002-instruments.sql`
- `src/data-storage/sync-engine/test/schema.test.ts` — 增加 instruments 表列字段测试
