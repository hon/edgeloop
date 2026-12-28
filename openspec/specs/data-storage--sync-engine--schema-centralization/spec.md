# Schema 集中管理规范

## Purpose

DuckDB schema 定义的集中管理。

## Requirements

### Requirement: Schema 定义集成为一个模块

系统 SHALL 提供 `data-storage/sync-engine/src/sink/schema.ts`，作为 DuckDB 表结构定义的唯一权威来源。

#### Scenario: 导出 SCHEMA_SQL
- **WHEN** 从 `./sink/schema` 导入 `SCHEMA_SQL`
- **THEN** 导出值为包含完整建表 SQL 的字符串常量
- **AND** 包含 `kline_crypto`, `kline_a`, `adjust_factor_a`, `stock_info` 四张表的 `CREATE TABLE IF NOT EXISTS` 语句

#### Scenario: 导出字段名常量
- **WHEN** 从 `./sink/schema` 导入字段名常量
- **THEN** `CRYPTO_COLUMNS` 包含 `['exchange', 'symbol', 'interval', 'timestamp_start', 'open', 'high', 'low', 'close', 'volume', 'quote_volume', 'trades_count', 'taker_buy_volume', 'taker_buy_quote', 'open_interest', 'is_complete']`
- **AND** `A_STOCK_COLUMNS` 包含 `['instrument_id', 'interval', 'date_closed', 'open', 'high', 'low', 'close', 'volume', 'amount', 'adjust_flag', 'change_ratio', 'turnover_rate', 'trade_days']`

#### Scenario: 导出 TypeScript 行类型接口
- **WHEN** 从 `./sink/schema` 导入行类型
- **THEN** `CryptoKlineRow` 接口与 `kline_crypto` 表的列一一对应
- **AND** `AKlineRow` 接口与 `kline_a` 表的列一一对应
- **AND** 字段类型与 DuckDB 列类型兼容

### Requirement: DuckDBWriter 使用集中 schema

`DuckDBWriter` SHALL 从 `schema.ts` 引用建表语句和行类型，不再在自身文件中定义。

#### Scenario: DuckDBWriter.initialize 使用 schema
- **WHEN** 调用 `db.initialize()`
- **THEN** DuckDBWriter 使用从 `schema.ts` 导入的 `SCHEMA_SQL` 建表
- **AND** `db-writer.ts` 中不再包含 `SCHEMA_SQL` 字符串常量

#### Scenario: DuckDBWriter 方法使用 schema 类型
- **WHEN** `insertCrypto()` 和 `insertAStock()` 的参数声明
- **THEN** 使用从 `schema.ts` 导入的 `CryptoKlineRow` 和 `AKlineRow` 类型

### Requirement: LocalDataStore 使用集中 schema

`LocalDataStore` SHALL 从 `schema.ts` 引用字段名常量和类型，构造 SQL 查询时使用字段名常量而非硬编码字符串。

#### Scenario: LocalDataStore 查询使用字段名常量
- **WHEN** `query()` 方法构造 `SELECT` 语句
- **THEN** 字段列表使用从 `schema.ts` 导入的 `CRYPTO_COLUMNS` 或 `A_STOCK_COLUMNS`
- **AND** 构造方式为 `SELECT ${CRYPTO_COLUMNS.join(', ')} FROM kline_crypto WHERE ...`

#### Scenario: 新增表时同步成本最小
- **WHEN** 未来需要新增一张表（如 `kline_future`）
- **THEN** 只需在 `schema.ts` 中增加一个建表 SQL 段、一组字段常量和一个行类型接口
- **AND** DuckDBWriter 和 LocalDataStore 两处无需任何修改
