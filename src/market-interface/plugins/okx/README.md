# @hon/trading-agents/market-data-okx-plugin

OKX 交易所市场数据插件。通过 `DataSourcePlugin` 接口接入系统，提供 OKX 永续合约的历史 K 线数据查询。

## 快速开始

```ts
import { registry } from '@hon/trading-agents/market-data'
import { OkxPlugin } from '@hon/trading-agents/market-data-okx-plugin'

// 创建插件实例（凭证可在 connect() 时传入，覆盖构造参数）
const plugin = new OkxPlugin({
  apiKey: 'your-api-key',
  secretKey: 'your-secret-key',
  passphrase: 'your-passphrase',
})

// 注册到系统
registry.register('okx', plugin)

// 查询 BTC 永续合约日 K 线
const source = registry.create('okx', {})
const candles = await source.fetchHistorical({
  type: 'candle',
  symbol: 'OKX:BTC-USDT-SWAP',
  interval: '1d',
  from: 1700000000000,
  to: 1700086400000,
})
```

## API 概览

### `OkxPlugin`

`DataSourcePlugin` 接口实现，`id = 'okx'`。

- `constructor(config: OkxClientConfig)` — 传入 API 凭证
- `connect(config)` — 初始化 `OkxClient`，`config` 可覆盖构造时传入的凭证
- `disconnect()` — 关闭客户端连接
- `availableSymbols()` — 返回所有可交易永续合约列表
- `fetchHistorical(query)` — 查询历史 K 线数据，仅支持 `type: 'candle'`
- `subscribe()` — 当前不支持（抛出错误）
- `unsubscribe()` — 空操作

### `OkxClient`

OKX REST API 客户端，封装认证签名和 HTTP 请求。

- `getCandles(params)` — 获取 K 线数据
- `getInstruments()` — 获取可交易合约列表
- 自动检测 `https_proxy` / `http_proxy` 环境变量，通过 HTTP CONNECT 隧道发送请求
- 使用持久化 TLS 连接（keep-alive），多条请求复用同一隧道，避免反复建连

### 配置类型

```ts
interface OkxClientConfig {
  apiKey: string
  secretKey: string
  passphrase: string
  baseUrl?: string       // 默认 https://www.okx.com
  fetchFn?: typeof fetch // 自定义 fetch，用于代理等场景
  proxyUrl?: string      // HTTP 代理地址，默认从环境变量读取
}
```

### 数据映射

- `parseSymbol(symbol)` — 解析 `OKX:INST_ID` 格式为 OKX 产品 ID
- `intervalToOkxBar(interval)` — 统一 Interval → OKX bar 格式（如 `'1h'` → `'1H'`）
- `okxCandleRowToCandle(row, interval)` — 单行 OKX 原始 K 线 → `Candle`
- `okxCandlesToCandles(rows, interval)` — 批量转换

## 关联文档

- [OKX 插件设计规范](../../../../openspec/specs/market-interface--okx-plugin/spec.md)
- [市场数据包设计规范](../../../../openspec/specs/market-interface--data/spec.md)
