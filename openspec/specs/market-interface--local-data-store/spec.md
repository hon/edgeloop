---
status: deprecated
deprecated_at: 2026-06-25
superseded_by: openspec/specs/market-interface--data/spec.md
reason: "DuckDB 已移除，LocalDataStore 已被 PgDataStore 取代，代码入口为 src/market-interface/data/"
---

# LocalDataStore 本地数据存储规范

> ⚠️ **已废弃** — DuckDB 已移除，LocalDataStore 已被 `PgDataStore` 取代，详见 [market-interface--data](../market-interface--data/spec.md)。

## Purpose

DuckDB LocalDataStore 的查询、批量查询与生命周期规范（已废弃，由 PgDataStore 取代）。

## Requirements

### Requirement: 消费者通过 LocalDataStore 读取 DuckDB 数据

系统 SHALL 提供 `LocalDataStore` 类，作为从本地 DuckDB 读取历史 K 线数据的唯一入口点。消费者不再通过 `DataSourcePlugin` 接口访问数据。

#### Scenario: 查询加密货币 K 线
- **WHEN** 调用 `store.query({ symbol: 'OKX:BTC-USDT', interval: '1h', from: 1700000000000, to: 1700086400000 })`
- **THEN** 系统根据 `OKX:` 前缀自动路由到 `kline_crypto` 表，使用 `exchange=OKX, symbol=BTC-USDT, interval=1h, timestamp_start >= from, timestamp_start < to` 条件查询
- **AND** 返回 `MarketDataEvent[]`，每个事件的 `meta.source = 'local'`，`payload` 为标准 `Candle` 类型

#### Scenario: 查询 A 股 K 线
- **WHEN** 调用 `store.query({ symbol: 'TICKFLOW:600519', interval: '1d', from: 1700000000000, to: 1700086400000 })`
- **THEN** 系统根据 `TICKFLOW:` 前缀自动路由到 `kline_a` 表，使用 `instrument_id=600519, interval=1d, date_closed` 范围条件查询
- **AND** 返回 `MarketDataEvent[]`，时间戳由 `date_closed` 字段转换

### Requirement: LocalDataStore 支持批量查询

系统 SHALL 提供 `batch()` 方法，接收 `QueryOptions[]` 数组并并发执行所有查询。

#### Scenario: 批量查询多个标的
- **WHEN** 调用 `store.batch([{ symbol: 'OKX:BTC-USDT', ... }, { symbol: 'OKX:ETH-USDT', ... }])`
- **THEN** 系统并发执行所有查询（`Promise.all`）
- **AND** 返回 `MarketDataEvent[][]`，外层数组与输入顺序一致

### Requirement: LocalDataStore 支持获取可用标的

系统 SHALL 提供 `getAvailableSymbols()` 方法，返回 DuckDB 中所有已同步的标的列表。

#### Scenario: 获取全部可用标的
- **WHEN** 调用 `store.getAvailableSymbols()`
- **THEN** 系统从 `kline_crypto` 查询 `SELECT DISTINCT exchange, symbol`，从 `kline_a` 查询 `SELECT DISTINCT instrument_id`
- **AND** 对 `kline_a` 的 `instrument_id`，exchange 默认映射为 `TICKFLOW`
- **AND** 返回 `SymbolDescriptor[]`

#### Scenario: 按数据源过滤
- **WHEN** 调用 `store.getAvailableSymbols({ source: 'OKX' })`
- **THEN** 仅返回 `exchange = 'OKX'` 的标的

#### Scenario: 按市场类型过滤
- **WHEN** 调用 `store.getAvailableSymbols({ kind: 'crypto' })`
- **THEN** 仅返回 `kline_crypto` 表中的标的
- **AND** `kind: 'a-stock'` 时仅返回 `kline_a` 表中的标的

### Requirement: LocalDataStore 支持查询同步状态

系统 SHALL 提供 `getSyncStatus()` 方法，返回各数据源的同步状态信息。

#### Scenario: 查询同步状态
- **WHEN** 调用 `store.getSyncStatus()`
- **THEN** 系统从 `sync_state` 表或 `SyncStateManager` 读取记录
- **AND** 返回 `SyncStatus[]`，每条包含 `exchange`, `symbol`, `interval`, `lastSync`, `rowCount`

### Requirement: 空数据库时返回明确错误

`LocalDataStore` SHALL 在 DuckDB 文件不存在或关键表为空时返回可操作的错误信息。

#### Scenario: 数据库文件不存在
- **WHEN** 调用 `store.query(...)` 但 DuckDB 文件不存在
- **THEN** 系统抛出包含 `"数据库尚未同步，请先运行 sync-engine"` 的错误

#### Scenario: 关键表为空
- **WHEN** 调用 `store.query(...)` 但 `kline_crypto` 和 `kline_a` 表均无数据
- **THEN** 系统抛出包含 `"数据库表为空，请先运行 sync-engine 同步数据"` 的错误

### Requirement: LocalDataStore 生命周期管理

系统 SHALL 提供 `close()` 方法释放 DuckDB 连接资源。

#### Scenario: 正常关闭
- **WHEN** 调用 `store.close()`
- **THEN** DuckDB 连接和数据库实例被正确关闭
- **AND** 后续调用 `query()` 等方法抛出 `"LocalDataStore 已关闭"` 错误
