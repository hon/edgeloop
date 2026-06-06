## Why

交易系统需要接入 OKX 永续合约行情数据用于策略回测和实时监控。OKX 是交易量最大的加密货币交易所之一，提供完善的 REST 和 WebSocket API。通过实现 OKX 数据源插件，对接已有的 market-data 包中的 `DataSourcePlugin` 接口，扩展系统可接入的数据源生态。

## What Changes

- 新建 `packages/market-data-okx-plugin/` 包，发布为 `@hon/trading-agents/market-data-okx-plugin`
- 实现 `OkxClient` 封装 OKX REST API（`/api/v5/market/candles`、`/api/v5/public/instruments`）
- 实现 HMAC-SHA256 签名认证
- 实现 `OkxPlugin` 实现 `DataSourcePlugin` 接口
- 支持永续合约 K 线历史数据查询
- WebSocket 实时订阅预留扩展点

## Capabilities

### New Capabilities
- `okx-plugin`: OKX 永续合约行情数据源插件，提供 K 线历史数据查询和标的元数据查询

### Modified Capabilities
- `market-data`: 扩展 `DataSourcePlugin` 生态系统，新增一个可注册的数据源插件实现

## Impact

- 新增 `packages/market-data-okx-plugin/` 包
- 依赖：`rxjs`、`@hon/trading-agents-types`、`@hon/trading-agents/market-data`
- 开发依赖：`tsup`、`typescript`、`vitest`
- 无 breaking changes，纯新增
