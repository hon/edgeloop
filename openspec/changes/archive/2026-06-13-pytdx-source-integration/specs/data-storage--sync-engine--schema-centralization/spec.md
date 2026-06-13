# data-storage--sync-engine--schema-centralization delta

## MODIFIED Requirements

### Requirement: Schema 定义集成为一个模块（扩展）

`data-storage/sync-engine/src/sink/schema.ts` SHALL 在现有的 4 张表基础上做以下扩展：

1. `kline_a`、`adjust_factor_a`、`stock_info` 三张 Canonical 表各新增 `data_source VARCHAR NOT NULL DEFAULT 'TICKFLOW'` 列
2. UNIQUE 约束更新：`kline_a` 的 UNIQUE 从 `(instrument_id, "interval", date_closed, adjust_flag)` 改为 `(instrument_id, "interval", date_closed, adjust_flag, data_source)`；`adjust_factor_a` 从 `(instrument_id, date)` 改为 `(instrument_id, date, data_source)`；`stock_info` 从 `PRIMARY KEY (instrument_id)` 改为 `PRIMARY KEY (instrument_id, data_source)`
3. 新增 Layer 2 Provider-Native 建表 SQL：`pytdx_financial`、`pytdx_xdxr`、`pytdx_category`
4. `A_STOCK_COLUMNS` 常量追加 `'data_source'` 字段

#### Scenario: A_STOCK_COLUMNS 包含 data_source

- **WHEN** 从 `./sink/schema` 导入 `A_STOCK_COLUMNS`
- **THEN** 返回值为 `['instrument_id', 'data_source', 'interval', 'date_closed', 'open', 'high', 'low', 'close', 'volume', 'amount', 'adjust_flag', 'change_ratio', 'turnover_rate', 'trade_days', 'fetched_at']`

#### Scenario: SCHEMA_SQL 包含 Layer 2 表

- **WHEN** 调用 `db.initialize()`
- **THEN** `pytdx_financial`、`pytdx_xdxr`、`pytdx_category` 三张表被创建
- **AND** 建表 SQL 与 Layer 1 表在同一 `SCHEMA_SQL` 常量中维护

### Requirement: DuckDBWriter 使用扩展后的 schema（更新）

`DuckDBWriter.insertAStock()` SHALL 在 INSERT SQL 中增加 `data_source` 列，`AKlineRow` 类型 SHALL 新增 `dataSource` 字段。

#### Scenario: insertAStock 写入 data_source 列

- **WHEN** 调用 `db.insertAStock(rows)`
- **THEN** SQL 中包含 `INSERT OR IGNORE INTO kline_a (instrument_id, data_source, ...)`
- **AND** `rows` 中的每个 `AKlineRow` 的 `dataSource` 字段被写入 `data_source` 列
