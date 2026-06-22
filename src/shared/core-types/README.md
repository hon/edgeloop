# @hon/edgeloop-types

共享核心类型定义包。为整个 monorepo 提供统一的交易数据结构、类型别名和工具函数，是所有业务包的唯一类型依赖。

## 快速开始

```bash
pnpm --filter @hon/edgeloop-types build
pnpm --filter @hon/edgeloop-types test
```

### 使用示例

```ts
import {
  interval, parseSymbol,
  type Interval, type Candle, type Trade, type Quote,
  type SymbolDescriptor, type MarketDataEvent,
} from '@hon/edgeloop-types'

// 创建类型安全的周期值
const period = interval('1h') // => '1h' as Interval
const daily = interval('1D')  // => '1D' as Interval

// 解析交易对字符串
const desc = parseSymbol('ALPACA:BTC/USD')
// => { exchange: 'ALPACA', base: 'BTC', quote: 'USD' }

// 使用数据载荷类型
const candle: Candle = {
  open: 50000, high: 51000, low: 49500, close: 50500,
  volume: 1000, timestamp: Date.now(),
}
```

## API 概览

### 类型

| 导出 | 说明 |
|------|------|
| `Interval` | Branded string 周期类型，格式 `'1m'`, `'5m'`, `'1h'`, `'1D'`, `'1W'`, `'1M'` |
| `Candle` | K 线数据：`open`, `high`, `low`, `close`, `volume`, `timestamp` |
| `Trade` | 逐笔成交：`price`, `size`, `side`, `timestamp` |
| `Quote` | 最优买卖报价：`bid`, `ask`, `bidSize`, `askSize`, `timestamp` |
| `OrderBook` | 深度订单簿：`bids`, `asks`, `timestamp` |
| `OrderBookEntry` | 订单簿条目：`price`, `size` |
| `MarketDataEvent` | 统一市场数据事件（含 `type` 标签和 `payload`） |
| `SymbolDescriptor` | 结构化交易对描述符：`{ exchange, base, quote?, suffix? }` |
| `EventMeta` | 事件元数据：`{ source, receivedAt }` |
| `BaseQuery` | 基础查询参数 |
| `HistoricalQuery` | 历史数据查询：`symbol`, `interval`, `from`, `to` |
| `User` | 用户记录：`id`, `username`, `displayName`, `role`, `email`, `isActive`, `createdAt`, `updatedAt`, `lastLoginAt` |
| `UserRole` | 用户角色联合类型：`'admin' \| 'trader' \| 'analyst' \| 'user'` |
| `JwtPayload` | JWT Payload：`sub`（用户ID）、`role`、`iat`、`exp` |

### 函数

| 函数 | 说明 |
|------|------|
| `interval(s)` | 创建类型安全的 `Interval` 值，格式非法时抛出 |
| `parseSymbol(s)` | 解析 `'EXCHANGE:BASE/QUOTE'` 格式为结构化描述符 |

## 关联文档

- [共享类型定义规范](../../../openspec/specs/shared--core-types/spec.md)
- [用户身份类型](../src/user.ts) — `User`, `UserRole`, `JwtPayload` 类型定义（`@hon/edgeloop-types`）
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
