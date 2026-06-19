## ADDED Requirements

### Requirement: PgDataStore 查询接口
PgDataStore SHALL 实现 `query(options)` 方法，返回 `MarketDataEvent[]`，调用方无需感知底层是 DuckDB 还是 PG。

#### Scenario: 按交易对 + 周期 + 时间范围查询
- **WHEN** `query({ symbol: 'OKX:BTC/USDT', interval: '1h', from, to })` 被调用
- **THEN** 返回该时间范围内的 K 线数据数组

### Requirement: PgDataStore 批量查询
PgDataStore SHALL 实现 `batch(queries)` 方法，一次调用处理多个查询。

#### Scenario: 批量查询多个交易对
- **WHEN** `batch([query1, query2])` 被调用
- **THEN** 返回对应的两个结果数组

### Requirement: PgDataStore 获取可用交易对
PgDataStore SHALL 实现 `getAvailableSymbols()` 返回所有有数据的交易对列表。

#### Scenario: 获取可用交易对
- **WHEN** `getAvailableSymbols()` 被调用
- **THEN** 返回 `SymbolDescriptor[]`，按 exchange + symbol 聚合

### Requirement: DB_KIND 环境变量切换读取端
Scanner SHALL 通过 `DB_KIND` 环境变量选择 `PgDataStore` 或 `LocalDataStore`。

#### Scenario: DB_KIND=postgresql 时使用 PgDataStore
- **WHEN** 环境变量 `DB_KIND=postgresql`
- **THEN** Scanner 查询走 PG 端

#### Scenario: DB_KIND 未设置时默认 LocalDataStore
- **WHEN** 环境变量未设置
- **THEN** Scanner 查询走 DuckDB 端（保持向后兼容）

### Requirement: Orchestrator 健康检查适配 PG
Orchestrator 健康检查 SHALL 支持 PG 连通性验证，替代 DuckDB `SELECT 1`。

#### Scenario: PG 模式下健康检查
- **WHEN** `DB_KIND=postgresql` 且 orchestrator 启动
- **THEN** `/sync/health` 端点执行 PG `SELECT 1` 验证连通性
