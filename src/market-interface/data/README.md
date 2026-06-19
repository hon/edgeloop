# @hon/trading-agents/market-data

市场数据核心包。提供 `PgDataStore`（PostgreSQL+TimescaleDB）数据查询，是消费者的统一数据入口。

## 快速开始

```ts
import { PgDataStore } from '@hon/trading-agents/market-data'

const store = new PgDataStore('postgres://ta:ta_dev@localhost:5432/trading_agents')

// 查询历史 K 线
const candles = await store.query({
  symbol: 'OKX:BTC/USDT',
  interval: '1h',
  from: Date.now() - 86400000 * 7,
  to: Date.now(),
})

// 批量查询
const [btc, eth] = await store.batch([
  { symbol: 'OKX:BTC/USDT', interval: '1h', from: 1700000000000, to: 1700086400000 },
  { symbol: 'OKX:ETH/USDT', interval: '1h', from: 1700000000000, to: 1700086400000 },
])
```

## API 概览

### `PgDataStore`

PostgreSQL + TimescaleDB 数据查询层。基于 `postgres.js`，连接池（max: 10）支持并发查询。

| 方法 | 说明 |
|------|------|
| `query(options)` | 查询单个标的的 K 线数据，返回 `MarketDataEvent[]` |
| `batch(queries)` | 批量查询，`Promise.all` 并发执行 |
| `getAvailableSymbols(filter?)` | 获取可用标的列表，支持按 source/kind 过滤 |
| `getSyncStatus()` | 查询各标的同步状态 |
| `queryRaw(sql)` | 执行原始 SQL 查询（用于健康检查等内部用途） |
| `close()` | 释放 PG 连接池 |

### 核心类型

| 导出 | 类型 | 说明 |
|------|------|------|
| `PgDataStore` | `class` | PostgreSQL+TimescaleDB 数据查询实现 |
| `QueryOptions` | `interface` | 查询参数（`symbol`, `interval`, `from`, `to`） |
| `SyncStatus` | `interface` | 同步状态信息 |

## 关联文档

- [PostgreSQL + TimescaleDB 迁移设计 §4.2](../../../openspec/specs/global/postgresql-timescaledb-migration.md)
- [数据管道重构设计](../../../openspec/specs/global/data-pipeline-restructure.md)
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
