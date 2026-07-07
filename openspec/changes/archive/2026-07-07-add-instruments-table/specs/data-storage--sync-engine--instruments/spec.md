# 标的元数据表（instruments）

## ADDED Requirements

### Requirement: instruments 表结构

系统 SHALL 包含一张 `instruments` 表，作为所有交易标的的统一元数据真相源。

#### Scenario: 建表幂等

- **WHEN** 执行 `CREATE TABLE IF NOT EXISTS instruments`
- **THEN** 表已存在时不报错，表结构满足以下定义：
  - `id` UUID 主键，默认 `gen_random_uuid()`
  - `exchange` VARCHAR(64) NOT NULL — 交易所/数据源标识
  - `symbol` VARCHAR(64) NOT NULL — 标的代码/交易对
  - `market_type` VARCHAR(16) NOT NULL — `'crypto'` 或 `'a-stock'`
  - `instrument_type` VARCHAR(16) NOT NULL — `'spot'`、`'perpetual'`、`'future'`、`'option'`
  - `name` VARCHAR(256) — 可读名称（如"贵州茅台"，可选）
  - `status` VARCHAR(16) NOT NULL DEFAULT `'active'` — `'active'`、`'inactive'`、`'delisted'`
  - `metadata` JSONB NOT NULL DEFAULT `'{}'`
  - `created_at` TIMESTAMPTZ NOT NULL DEFAULT `now()`
  - UNIQUE 约束 `(exchange, symbol)`

### Requirement: DbWriter 接口 — insertInstruments

`DbWriter` 接口 SHALL 提供 `insertInstruments(rows: InstrumentsRow[]): Promise<void>` 方法，用于批量写入标的记录。

#### Scenario: 批量写入幂等

- **WHEN** 调用 `insertInstruments` 传入包含 `(exchange='OKX', symbol='BTC/USDT')` 的行
- **THEN** 该行被写入 `instruments` 表
- **WHEN** 再次以相同 `(exchange, symbol)` 写入
- **THEN** 写操作幂等不报错（`ON CONFLICT DO NOTHING`），不更新已有行

#### Scenario: 空数组安全

- **WHEN** 传入空数组
- **THEN** 不做任何操作，不报错

### Requirement: SCHEMA_SQL 同步

`schema.ts` 中的 `SCHEMA_SQL` SHALL 包含 `instruments` 表的建表语句，`INSTRUMENTS_COLUMNS` SHALL 导出全部字段名，`parseExpectedSchema` 的测试 SHALL 覆盖 `instruments`。

#### Scenario: SCHEMA_SQL 包含 instruments

- **WHEN** 检查 `SCHEMA_SQL`
- **THEN** 它包含 `CREATE TABLE IF NOT EXISTS instruments`

#### Scenario: INSTRUMENTS_COLUMNS 完整

- **WHEN** 检查 `INSTRUMENTS_COLUMNS`
- **THEN** 字段列表包含：`id`, `exchange`, `symbol`, `market_type`, `instrument_type`, `name`, `status`, `metadata`, `created_at`

#### Scenario: parseExpectedSchema 可解析 instruments

- **WHEN** 调用 `parseExpectedSchema(SCHEMA_SQL)`
- **THEN** 返回的 Map 包含 `'instruments'` 键，其 `columns` Set 包含上述字段
