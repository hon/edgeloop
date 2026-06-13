# market-interface--local-data-store delta

## MODIFIED Requirements

### Requirement: QueryOptions 支持按 dataSource 过滤

`QueryOptions` 接口 SHALL 新增可选字段 `dataSource?: string`。不传时保持向后兼容（返回所有源的数据）。

#### Scenario: 按 dataSource 过滤查询

- **WHEN** 调用 `store.query({ symbol: 'PYTDX:600519', interval: '1d', from, to, dataSource: 'PYTDX' })`
- **THEN** 仅返回 `data_source = 'PYTDX'` 的行

### Requirement: query() 路由逻辑扩展

`query()` 方法 SHALL 将硬编码的 `if (exchange === 'TICKFLOW')` 替换为基于 `A_STOCK_EXCHANGES` 集合的路由判断，使 `PYTDX` 前缀也能正确路由到 `queryAKline`。

#### Scenario: PYTDX 前缀路由到 A 股查询

- **WHEN** 调用 `store.query({ symbol: 'PYTDX:600519', interval: '1d', from, to })`
- **THEN** 路由到 `queryAKline('PYTDX', '600519', ...)` 而非 `queryCrypto`

### Requirement: queryAKline SQL 支持 dataSource 过滤

`queryAKline()` 方法 SHALL 增加可选 `dataSource` 参数，并在 SQL WHERE 子句中添加条件 `AND data_source = $N`（当 `dataSource` 传入时）。

#### Scenario: queryAKline 带 dataSource 过滤

- **WHEN** `queryAKline` 收到 `dataSource = 'PYTDX'`
- **THEN** SQL 包含 `AND data_source = $5`
- **AND** 返回的行仅包含 `data_source = 'PYTDX'` 的数据

### Requirement: getAvailableSymbols 支持按 data_source 过滤

`getAvailableSymbols()` 的 A 股查询 SHALL 支持 `filter.source` 参数，在 SQL 中添加 `WHERE data_source = $1` 过滤。

#### Scenario: getAvailableSymbols 按 PYTDX 过滤

- **WHEN** 调用 `store.getAvailableSymbols({ kind: 'a-stock', source: 'PYTDX' })`
- **THEN** 仅返回 `kline_a` 中 `data_source = 'PYTDX'` 的标的
