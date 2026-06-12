# @hon/trading-agents/market-data

市场数据核心包。提供 `LocalDataStore` 从本地 DuckDB 读取历史 K 线数据，是消费者的统一数据入口。

## 快速开始

```ts
import { LocalDataStore } from '@hon/trading-agents/market-data'

const store = new LocalDataStore('data/market-data-sync/kline.db')

// 查询历史 K 线
const candles = await store.query({
  symbol: 'OKX:BTC-USDT',
  interval: '1h',
  from: 1700000000000,
  to: 1700086400000,
})

// 批量查询
const [btc, eth] = await store.batch([
  { symbol: 'OKX:BTC-USDT', interval: '1h', from: 1700000000000, to: 1700086400000 },
  { symbol: 'OKX:ETH-USDT', interval: '1h', from: 1700000000000, to: 1700086400000 },
])
```

## API 概览

### `LocalDataStore`

从本地 DuckDB 读取历史 K 线数据的统一入口。根据 symbol 前缀自动路由到正确的表。

| 方法 | 说明 |
|------|------|
| `query(options)` | 查询单个标的的 K 线数据，返回 `MarketDataEvent[]` |
| `batch(queries)` | 批量查询，`Promise.all` 并发执行 |
| `getAvailableSymbols(filter?)` | 获取可用标的列表，支持按 source/kind 过滤 |
| `getSyncStatus()` | 查询各标的同步状态 |
| `close()` | 释放 DuckDB 连接 |

### 核心类型

- `LocalDataStore` — 本地数据存储类
- `QueryOptions` — 查询参数（`symbol`, `interval`, `from`, `to`）
- `SyncStatus` — 同步状态信息

## 关联文档

- [LocalDataStore 设计规范](../../../openspec/specs/market-interface--local-data-store/spec.md)
- [数据管道重构设计](../../../openspec/specs/global/data-pipeline-restructure.md)
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
