## Why

该项目需要接入 A 股行情数据用于量化回测和实时监控。TickFlow 提供免费层（日K线、标的元数据）和付费层（分钟K线、WebSocket 实时行情），是当前性价比最高的选择。通过实现 TickFlow 数据源插件，对接已有的 market-data 包中的 DataSourcePlugin 接口。

## What Changes

- 新建 `packages/market-data-plugin-tickflow/` 包，发布为 `@hon/trading-agents/market-data-plugin-tickflow`
- 实现 `TickFlowClient` 封装 TickFlow REST API（`/v1/klines`、`/v1/instruments`）
- 实现 `TickFlowPlugin` 实现 `DataSourcePlugin` 接口
- 免费层支持：`availableSymbols()`、`fetchHistorical()`（仅日K线）
- 付费层预留：`subscribe()`（WebSocket 实时行情）、`fetchHistorical()`（分钟K线）
- 更新 market-data 包的注册入口以注册 TickFlowPlugin

## Capabilities

### New Capabilities
- `tickflow-plugin`: TickFlow 行情数据源插件，提供 A 股日K线历史数据和标的元数据查询

### Modified Capabilities
- `market-data`: 扩展 DataSourcePlugin 生态系统，新增一个可注册的数据源插件实现

## Impact

- 新增 `packages/market-data-plugin-tickflow/` 包
- 依赖：`rxjs`、`@hon/trading-agents-types`、`@hon/trading-agents/market-data`
- 开发依赖：`tsup`、`typescript`、`vitest`
- 无 breaking changes，纯新增
