# @hon/trading-agents/market-data-tickflow-plugin

TickFlow 市场数据插件。通过 `DataSourcePlugin` 接口接入系统，提供 A 股（上海/深圳）等市场的历史 K 线数据查询。

## 快速开始

```ts
import { registry } from '@hon/trading-agents/market-data'
import { TickFlowPlugin } from '@hon/trading-agents/market-data-tickflow-plugin'

// 创建插件实例（免费层无需 apiKey）
const plugin = new TickFlowPlugin({})

// 注册到系统
registry.register('tickflow', plugin)

// 查询贵州茅台日 K 线
const source = registry.create('tickflow', {})
const candles = await source.fetchHistorical({
  type: 'candle',
  symbol: 'SH:600519',
  interval: '1d',
  from: 1700000000000,
  to: 1700086400000,
})
```

## API 概览

### `TickFlowPlugin`

`DataSourcePlugin` 接口实现，`id = 'tickflow'`。

- `constructor(config: TickFlowClientConfig)` — 传入 API 配置
- `connect(config)` — 初始化 `TickFlowClient`
- `disconnect()` — 清理资源
- `availableSymbols()` — 返回上海和深圳交易所的全部股票标的
- `fetchHistorical(query)` — 查询历史 K 线数据，仅支持 `type: 'candle'`
- `subscribe()` — 当前不支持（抛出错误）
- `unsubscribe()` — 空操作

### `TickFlowClient`

TickFlow REST API 客户端。

- `getKlines(query)` — 查询历史 K 线数据
- `getInstruments(symbols)` — 查询多个交易品种信息
- `getExchanges()` — 获取支持的交易所列表
- `getExchangeInstruments(exchange, type?)` — 查询指定交易所的交易品种

### 配置类型

```ts
interface TickFlowClientConfig {
  apiKey?: string   // API Key（免费层无需传入）
  baseUrl?: string  // 默认 https://api.tickflow.org
}
```

### 数据映射

- `toTickflowSymbol(symbol)` — 统一格式 `EXCHANGE:BASE` → TickFlow 格式 `BASE.EXCHANGE`（如 `SH:600519` → `600519.SH`）
- `compactKlineToCandles(data, interval)` — TickFlow 列式紧凑格式 → `Candle[]`
- `instrumentToSymbol(instrument)` — TickFlow 品种信息 → `SymbolDescriptor`

## 关联文档

- [TickFlow 插件设计规范](../../../../openspec/specs/market-interface--tickflow-plugin/spec.md)
- [市场数据包设计规范](../../../../openspec/specs/market-interface--data/spec.md)
