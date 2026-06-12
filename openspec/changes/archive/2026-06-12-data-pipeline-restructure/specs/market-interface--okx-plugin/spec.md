# OKX 市场数据插件规范

## 概述

OKX 永续合约市场数据插件。通过 `DataSourcePlugin` 接口接入系统，提供 K 线数据查询功能。

包名: `@hon/trading-agents/market-data-okx-plugin`
目录: `packages/market-data-okx-plugin/`

## 数据流

```
apps/server (消费者)
        │
        ▼
  ┌──────────────────┐
  │   OkxPlugin      │  DataSourcePlugin 接口实现
  │   id = 'okx'     │
  └──────┬───────────┘
         │
  ┌──────▼───────────┐
  │   OkxClient      │  REST API 客户端
  │   HMAC-SHA256    │  HTTPS 请求
  │   签名认证        │◀────────▶ OKX /api/v5/*
  └──────┬───────────┘
         │
  ┌──────▼───────────┐
  │   Mappers        │  OKX 列式数据 ↔ Candle 转换
  └──────────────────┘
```

## 核心类型

### OkxClientConfig

```typescript
interface OkxClientConfig {
  apiKey: string        // OK-ACCESS-KEY
  secretKey: string     // 用于签名的 Secret
  passphrase: string    // OK-ACCESS-PASSPHRASE
  baseUrl?: string      // 默认 https://www.okx.com
}
```

### GetCandlesParams

```typescript
interface GetCandlesParams {
  instId: string     // OKX 产品 ID，如 BTC-USDT-SWAP
  bar?: string       // K线周期，OKX 格式：1m, 5m, 1H, 1D, 1W 等
  after?: number     // 分页 — 该时间戳之前的 K 线
  before?: number    // 分页 — 该时间戳之后的 K 线
  limit?: number     // 最多 300
}
```

### 返回格式

OKX K 线 API 返回 `string[][]`，每行：
```
[ts, o, h, l, c, vol, volCcy, volCcyQuote, confirm]
```

- ts: Unix 毫秒时间戳
- o/h/l/c: 开/高/低/收 (string)
- vol: 成交量（张数）
- volCcy: 成交量（币）
- volCcyQuote: 成交量（计价币）
- confirm: "0" = 未确认, "1" = 已确认

## 功能需求

### Requirement: 符号格式 — 插件内部解析

系统 SHALL 使用 `EXCHANGE:SYMBOL` 格式作为统一交易对标识。

- 完整符号格式: `OKX:BTC-USDT-SWAP`
- 插件内部通过 `symbol.split(':')[1]` 提取 `instId`
- 前缀 `OKX` 用于标识数据源

#### Scenario: 符号解析

- **WHEN** 消费者传入 `symbol = 'OKX:BTC-USDT-SWAP'`
- **THEN** 插件提取 `instId = 'BTC-USDT-SWAP'` 用于 OKX API 请求

### Requirement: OkxClient 封装 OKX REST API

系统 SHALL 提供 `OkxClient` 类封装 OKX 的 HTTP API 调用。

- SHALL 支持通过 `apiKey`、`secretKey`、`passphrase` 配置鉴权
- SHALL 支持配置 `baseUrl`，默认 `https://www.okx.com`
- SHALL 对每个请求进行 HMAC-SHA256 签名
- SHALL 在 HTTP 错误时抛出带错误信息的异常
- SHALL 支持 `getCandles()` 方法获取 K 线数据

#### Scenario: 默认 baseUrl

- **WHEN** `config.baseUrl` 未指定
- **THEN** 使用 `https://www.okx.com`

#### Scenario: 签名计算

- **WHEN** 发起 `GET /api/v5/market/candles?instId=BTC-USDT-SWAP`
- **THEN** 请求头包含 `OK-ACCESS-KEY`、`OK-ACCESS-SIGN`、`OK-ACCESS-TIMESTAMP`、`OK-ACCESS-PASSPHRASE`
- **AND** `OK-ACCESS-SIGN` 为正确的 HMAC-SHA256 签名

#### Scenario: HTTP 错误传播

- **WHEN** API 返回非 2xx 状态码
- **THEN** 抛出包含 `Error code` 和 `Error message` 的异常

#### Scenario: 获取 K 线数据

- **WHEN** `client.getCandles({ instId: 'BTC-USDT-SWAP', bar: '1H', limit: 100 })`
- **THEN** 返回 OKX 原始数组格式 `string[][]`

### Requirement: 数据映射 — OKX 数组格式 → Candle[]

系统 SHALL 将 OKX 的 K 线数组格式转换为 core-types 定义的 `Candle[]`。

- SHALL 将 `ts` 映射为 `Candle` 对应 `MarketDataEvent.meta.timestamp`
- SHALL 将 `o`/`h`/`l`/`c` 从字符串转换为 `number`
- SHALL 将 `vol` 从字符串转换为 `number`
- SHALL 将传入的 `bar` 映射为 `Candle.interval`
- SHALL 提供 `intervalToOkxBar()` 函数实现 `Interval` ↔ OKX bar 格式互转（大小写处理）

#### Scenario: K 线数据正确映射

- **WHEN** 传入 `["1780732800000", "60971.5", "61476.8", "60841.7", "61330.5", "347585.44"]` 和 `interval('1H')`
- **THEN** 返回 `[{ interval: '1H', open: 60971.5, high: 61476.8, low: 60841.7, close: 61330.5, volume: 347585.44 }]`

### Requirement: OkxPlugin 实现 DataSourcePlugin 接口

系统 SHALL 提供 `OkxPlugin` 类实现 `DataSourcePlugin` 接口。

- `id` SHALL 为 `'okx'`
- `connect()` SHALL 初始化 `OkxClient`
- `disconnect()` SHALL 清理资源
- `availableSymbols()` SHALL 返回 `SymbolDescriptor[]`（通过 `GET /api/v5/public/instruments?instType=SWAP`）
- `fetchHistorical()` SHALL 支持 `type: 'candle'` 的 `HistoricalQuery`
- `fetchHistorical()` 对非 `candle` 的 query type SHALL 抛出 `Error('不支持的数据类型')`
- `subscribe()` SHALL 抛出 `Error('暂不支持实时订阅')`
- `unsubscribe()` SHALL 无操作

#### Scenario: 插件注册

- **WHEN** `registry.register('okx', new OkxPlugin(config))`
- **THEN** `registry.availablePlugins()` 包含 `'okx'`

#### Scenario: 获取永续合约列表

- **WHEN** 调用 `plugin.availableSymbols()`
- **THEN** 返回 `SymbolDescriptor[]`，每项包含 `exchange: 'OKX'`、`base`（如 `BTC-USDT-SWAP`）

#### Scenario: 拉取 K 线历史

- **WHEN** 调用 `plugin.fetchHistorical({ type: 'candle', symbol: 'OKX:BTC-USDT-SWAP', from: ..., to: ..., interval: interval('1H') })`
- **THEN** 返回 `MarketDataEvent[]`，每项 type 为 `'candle'`

#### Scenario: 不支持的数据类型抛出错误

- **WHEN** 调用 `plugin.fetchHistorical({ type: 'trade', ... })`
- **THEN** 抛出 `Error('不支持的数据类型')`

### Requirement: 包导出结构

包 `@hon/trading-agents/market-data-okx-plugin` SHALL 通过单一入口 `index.ts` 导出以下内容：

- `OkxClient` 类
- `OkxPlugin` 类
- `OkxClientConfig` 类型

#### Scenario: 消费者导入

- **WHEN** 消费者导入 `@hon/trading-agents/market-data-okx-plugin`
- **THEN** 可访问 `OkxClient`、`OkxPlugin`、`OkxClientConfig`

### Requirement: 未来 WebSocket 扩展预留

当前的代码结构设计 SHALL 为后续 WebSocket 实时订阅预留扩展点。

- `OkxClient` SHALL 后续可增加 `connectWebSocket()` 方法
- `OkxPlugin.subscribe()` SHALL 可升级为通过 WebSocket 返回实时 `Observable<MarketDataEvent>`
- 当前设计 SHALL 不需重构即可扩展

## 包依赖

```json
{
  "name": "@hon/trading-agents/market-data-okx-plugin",
  "dependencies": {
    "rxjs": "^7.8.0"
  },
  "devDependencies": {
    "@hon/trading-agents-types": "workspace:*",
    "@hon/trading-agents/market-data": "workspace:*"
  }
}
```

- `rxjs` 声明为 `dependency`（与 tickflow-plugin 一致）
- 包间依赖使用 `workspace:*` 协议

## 非功能性需求

1. **单元测试（TDD）** — 核心逻辑（mappers、client、plugin）使用 mock 覆盖所有场景，达到 90%+ 行覆盖率
2. **集成测试** — 编写集成测试验证真实的 REST API 通信（可选择运行，需要有效 API Key）
3. **错误处理** — 网络错误、API 错误、参数校验错误均有明确的错误消息
4. **限流** — 初始版本不做限流队列，但通过明确的错误传播让调用方感知 429 状态
