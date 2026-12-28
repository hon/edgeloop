# SyncSource 适配器规范

## Purpose

sync-engine 的 SyncSource 适配器（OKX/TickFlow）实现与代理 fetch 模块。

## Requirements

### Requirement: OkxAdapter 直连 OKX HTTP API

系统 SHALL 提供 `OkxAdapter` 类，实现 `SyncSource` 接口，内部直接实例化 `OkxClient`（HTTP 客户端），不再经过 `OkxPlugin`（DataSourcePlugin）。

#### Scenario: OkxAdapter 拉取 K 线直接返回 CryptoRawRow
- **WHEN** 调用 `adapter.fetchKlines('BTC-USDT', '1h', from, to)`
- **THEN** adapter 内部调用 `this.client.getCandles({ instId, bar, after, before })`
- **AND** mapper 将 `string[][]` 直接映射为 `CryptoRawRow[]`（含 `quoteVolume`, `tradesCount`, `takerBuyVolume` 等扩展字段）
- **AND** 不产生任何 `MarketDataEvent` 中间格式

#### Scenario: OkxAdapter construct 接受 fetchFn 参数
- **WHEN** 构造 `new OkxAdapter({ apiKey, fetchFn: proxyFn })`
- **THEN** `OkxClient` 内部使用传入的 `fetchFn`，支持代理隧道等自定义网络层
- **AND** 无需额外配置即可复用 cli.ts 中原有的代理链路

### Requirement: TickFlowAdapter 直连 TickFlow HTTP API

系统 SHALL 提供 `TickFlowAdapter` 类，实现 `SyncSource` 接口，内部直接实例化 `TickFlowClient`（HTTP 客户端），不再经过 `TickFlowPlugin`（DataSourcePlugin）。

#### Scenario: TickFlowAdapter 拉取 K 线直接返回 ARawRow
- **WHEN** 调用 `adapter.fetchKlines('600519', '1d', from, to)`
- **THEN** adapter 内部调用 `this.client.getKlines({ symbol, period, from, to })`
- **AND** `CompactKlineData` 直接映射为 `ARawRow[]`（含 `dateClosed`, `amount`, `changeRatio` 等扩展字段）
- **AND** 不产生任何 `MarketDataEvent` 中间格式

### Requirement: adapter 文件从 plugin 包迁移

`OkxAdapter` 依赖的 `client.ts`（OkxClient）、`mappers.ts`、`types.ts` SHALL 从 `market-interface/plugins/okx/src/` 迁移到 `data-storage/sync-engine/src/sources/okx/`，保留完整功能（含代理隧道 keep-alive 逻辑）。

`TickFlowAdapter` 依赖的 `client.ts`（TickFlowClient）、`mappers.ts`、`types.ts` SHALL 从 `market-interface/plugins/tickflow/src/` 迁移到 `data-storage/sync-engine/src/sources/tickflow/`，保留完整功能。

#### Scenario: OkxClient 迁移后行为不变
- **WHEN** 从新路径 `../../sources/okx/client` 导入 `OkxClient`
- **THEN** 客户端的所有方法（`getCandles`, `getInstruments`）行为与迁移前完全一致
- **AND** 代理隧道 keep-alive 逻辑正常工作
- **AND** `decodeChunkedBody()` 等内部方法行为不变

### Requirement: 代理 fetch 逻辑提取为独立模块

`cli.ts` 中的 `createProxyFetch()` 和 `doProxyFetch()` SHALL 提取为 `sources/okx/proxy.ts`。

#### Scenario: cli.ts 使用独立 proxy 模块
- **WHEN** cli.ts 注册 OkxAdapter 时传入代理 fetch
- **THEN** 通过 `import { createProxyFetch } from './sources/okx/proxy'` 引入
- **AND** `new OkxAdapter({ fetchFn: createProxyFetch(proxyUrl) })` 正常工作

### Requirement: OkxSource 和 TickFlowSource 被替代

原有的 `OkxSource` 和 `TickFlowSource`（包装 DataSourcePlugin 的适配器）SHALL 在迁移完成后移除。

#### Scenario: 旧 Source 文件删除
- **WHEN** 所有消费者已迁移到新 adapter
- **THEN** `source/okx-source.ts` 和 `source/tickflow-source.ts` 被删除
- **AND** `index.ts` 不再导出 `OkxSource` / `TickFlowSource`
