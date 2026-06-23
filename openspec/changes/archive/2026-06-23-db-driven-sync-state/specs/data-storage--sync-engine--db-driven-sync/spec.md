# DB 驱动的同步状态 Spec

## MODIFIED Requirements

### Requirement: 增量同步从数据库查询起始时间戳

同步引擎在增量模式下，SHALL 通过 `DbWriter.getMaxTimestamp(exchange, symbol, interval)` 查询每个标的的已同步数据最后时间戳，而非依赖外部状态文件。

#### Scenario: 标的已有数据 → 增量
- **WHEN** `getMaxTimestamp` 返回时间戳 `1234567890000`
- **THEN** `syncSymbol` 的 `from = 1234567890001`，仅拉取该时间之后的新 K 线

#### Scenario: 标的数据不存在 → 全量回填（隐式）
- **WHEN** `getMaxTimestamp` 返回 `null`（首次同步或数据被清除）
- **THEN** `syncSymbol` 的 `from = 0`，从最早可用数据开始全量拉取

#### Scenario: 全量同步模式
- **WHEN** `full` 参数为 `true`
- **THEN** `syncSymbol` 忽略 `getMaxTimestamp` 返回值，`from = 0`

## ADDED Requirements

### Requirement: DbWriter 接口新增 getMaxTimestamp 方法

`DbWriter` 接口 SHALL 新增 `getMaxTimestamp(exchange, symbol, interval)` 方法，返回指定标的指定周期的 K 线数据中最大 `timestamp_start` 值。

#### Scenario: Crypto K 线查询
- **WHEN** `exchange = 'OKX'`, `symbol = 'BTC-USDT-SWAP'`, `interval = '1D'`
- **THEN** 执行 `SELECT MAX(timestamp_start) FROM kline_crypto WHERE exchange='OKX' AND symbol='BTC-USDT-SWAP' AND interval='1D'`，返回时间戳或 `null`

#### Scenario: A 股 K 线查询
- **WHEN** `exchange = 'TICKFLOW'`, `symbol = '000001'`, `interval = '1D'`
- **THEN** 执行 `SELECT MAX(timestamp_start) FROM kline_a WHERE instrument_id='000001' AND interval='1D' AND data_source='TICKFLOW'`，返回时间戳或 `null`

#### Scenario: 无数据返回 null
- **WHEN** 指定标的在 DB 中无任何 K 线数据
- **THEN** 返回 `null`（`MAX` 聚合函数在空结果集上返回 `NULL`）
