## ADDED Requirements

### Requirement: TickFlowClient 封装 TickFlow REST API

系统 SHALL 提供 `TickFlowClient` 类封装 TickFlow 的 HTTP API 调用。

- SHALL 支持通过 `apiKey` 配置（可选，免费层无需传入）
- SHALL 支持配置 `baseUrl`，默认 `https://api.tickflow.org`
- SHALL 在请求头 `x-api-key` 中传递 API Key（如有配置）
- SHALL 在 HTTP 错误时抛出带错误信息的异常

#### Scenario: 免费层查询日K线

- **WHEN** `client.getKlines({ symbol: '600000.SH', period: '1d', count: 100 })`
- **THEN** 返回包含 100 根日K线的 `Candle[]`

#### Scenario: 付费接口返回 403

- **WHEN** 免费层调用分钟K线接口
- **THEN** 抛出包含 `need apiKey` 或 `permission` 的错误信息

### Requirement: 数据映射 — TickFlow 列式格式 → Candle[]

系统 SHALL 将 TickFlow 的紧凑列式 K 线格式转换为 core-types 定义的 `Candle[]`。

- SHALL 将 `timestamp[i]` 映射为 `Candle.timestamp`（Unix 毫秒）
- SHALL 将 `open[i]`、`high[i]`、`low[i]`、`close[i]`、`volume[i]` 映射到对应字段
- SHALL 将传入的 `period` 映射为 `Candle.interval`

#### Scenario: 列式数据正确映射

- **WHEN** 传入 `{ timestamp: [1000, 2000], open: [10, 11], close: [11, 12], high: [12, 13], low: [9, 10], volume: [100, 200], amount: [1000, 2200] }` 和 `interval('1d')`
- **THEN** 返回 `[{ interval: '1d', open: 10, high: 12, low: 9, close: 11, volume: 100 }, { interval: '1d', open: 11, high: 13, low: 10, close: 12, volume: 200 }]`

### Requirement: TickFlowPlugin 实现 DataSourcePlugin 接口

系统 SHALL 提供 `TickFlowPlugin` 类实现 `DataSourcePlugin` 接口。

- `id` SHALL 为 `'tickflow'`
- `connect()` SHALL 初始化 TickFlowClient（免费层无操作）
- `disconnect()` SHALL 清理资源
- `availableSymbols()` SHALL 返回 `SymbolDescriptor[]`
- `fetchHistorical()` SHALL 支持 `type: 'candle'` 的 HistoricalQuery
- `fetchHistorical()` 对非 `candle` 的 query type SHALL 抛出 `Error('不支持的数据类型')`
- `subscribe()` SHALL 抛出 `Error('需配置 apiKey 开启完整服务')`
- `unsubscribe()` SHALL 无操作

#### Scenario: 插件注册到 Registry

- **WHEN** `registry.register('tickflow', new TickFlowPlugin({}))`
- **THEN** `registry.availablePlugins()` 包含 `'tickflow'`

#### Scenario: 获取标的列表

- **WHEN** 调用 `plugin.availableSymbols()`
- **THEN** 返回 `SymbolDescriptor[]`，每项包含 `exchange`、`base`、`quote`

#### Scenario: 拉取日K线历史

- **WHEN** 调用 `plugin.fetchHistorical({ type: 'candle', symbol: '600000.SH', from: ..., to: ..., interval: interval('1d') })`
- **THEN** 返回 `MarketDataEvent[]`，每项 type 为 `'candle'`

#### Scenario: 不支持的数据类型抛出错误

- **WHEN** 调用 `plugin.fetchHistorical({ type: 'trade', ... })`
- **THEN** 抛出 `Error('不支持的数据类型')`

### Requirement: 包导出结构

包 `@hon/trading-agents/market-data-tickflow-plugin` SHALL 通过单一入口 `index.ts` 导出以下内容：

- `TickFlowClient` 类
- `TickFlowPlugin` 类
- `TickFlowClientConfig` 类型

#### Scenario: 消费者导入

- **WHEN** 消费者导入 `@hon/trading-agents/market-data-tickflow-plugin`
- **THEN** 可访问 `TickFlowClient`、`TickFlowPlugin`、`TickFlowClientConfig`
