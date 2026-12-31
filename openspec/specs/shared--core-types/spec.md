# 数据类型规范

## Purpose
所有包共享的核心类型定义。发布为 `@hon/edgeloop-types`。

## 时间戳
- 所有时间戳使用 Unix 毫秒 (`number`)
- 适用于内部结构和外部 API 参数
- 接口中不使用 `Date` 对象

## 交易对

### 字符串格式
```
EXCHANGE:BASE/QUOTE
```
示例: `ALPACA:BTC/USD`、`ALPACA:AAPL`、`BINANCE:ETH/USDT`

### 内部表示
```typescript
interface SymbolDescriptor {
  exchange: string
  base: string
  quote?: string    // 非货币对时为空（如股票）
  suffix?: string   // 可选，如期货到期月份
}
```

## K线周期
- Branded string 类型，创建时做类型安全校验
- 匹配模式: `^\d+[smhDWM]$`
- 大小写规则：日线以下（秒/分/时）用小写，日线以上（含）（日/周/月）用大写

```typescript
type Interval = string & { __brand: 'Interval' }

function interval(s: string): Interval {
  if (!/^\d+[smhDWM]$/.test(s)) throw new Error('无效的周期格式')
  return s as Interval
}
```

标准值: `'30s'`、`'1m'`、`'5m'`、`'15m'`、`'30m'`、`'1h'`、`'4h'`、`'1D'`、`'1W'`、`'1M'`

## 市场数据事件
采用 discriminated union — `type` + `payload` 模式。

### 事件元数据
```typescript
interface EventMeta {
  source: string    // 'alpaca', 'binance' 等
  symbol: string    // 统一格式: ALPACA:BTC/USD
  timestamp: number // Unix ms — 事件发生时间
  receivedAt: number // Unix ms — 系统接收时间
}
```

### 载荷类型
```typescript
interface Candle {
  interval: Interval
  open: number
  high: number
  low: number
  close: number
  volume: number
  trades?: number   // 可选，依赖数据源
}

interface Trade {
  price: number
  size: number
  side: 'buy' | 'sell' | 'unknown'
  tradeId: string
}

interface Quote {
  bidPrice: number
  bidSize: number
  askPrice: number
  askSize: number
}

interface OrderBookEntry {
  price: number
  size: number
  orderCount?: number
}

interface OrderBook {
  bids: OrderBookEntry[]
  asks: OrderBookEntry[]
  level: 1 | 2 | 3
}
```

### Union 类型
```typescript
type MarketDataEvent =
  | { type: 'candle';    meta: EventMeta; payload: Candle }
  | { type: 'trade';     meta: EventMeta; payload: Trade }
  | { type: 'quote';     meta: EventMeta; payload: Quote }
  | { type: 'orderbook'; meta: EventMeta; payload: OrderBook }
```

扩展方式：向 union 添加新条目，无需修改已有接口。

## Requirements

### Requirement: 包导出结构

包 `@hon/edgeloop-types` SHALL 通过单一入口 `index.ts` 导出所有公开类型。

- SHALL 导出 `MarketDataEvent` union 及其所有子类型
- SHALL 导出 `EventMeta`、`Candle`、`Trade`、`Quote`、`OrderBook`、`OrderBookEntry`
- SHALL 导出 `HistoricalQuery` union 及其所有子类型
- SHALL 导出 `SymbolDescriptor` 接口
- SHALL 导出 `Interval` 类型及 `interval()` 工厂函数
- SHOULD 导出 `parseSymbol()` 工具函数（string → SymbolDescriptor）
- SHALL NOT 引用 `fastify` 等框架类型（`FastifyRequest.user` 模块增强归 `@hon/edgeloop-shared-auth`），保持纯类型包可独立 build / typecheck 产出 `.d.ts`

#### Scenario: 从包入口导入公开类型
- **WHEN** `import { MarketDataEvent, Interval, interval, parseSymbol } from '@hon/edgeloop-types'`
- **THEN** 所有公开类型与工具函数均可正常导入使用

### Requirement: Interval 校验

`interval()` 函数 SHALL 在运行时校验输入格式。

#### 场景: 合法 Interval 创建
- **WHEN** 传入 `'30s'`、`'1m'`、`'5h'`、`'1D'`、`'1W'`、`'1M'` 等规范格式的值
- **THEN** 返回对应的 `Interval` 类型值

#### 场景: 非法 Interval 拒绝
- **WHEN** 传入 `'abc'`、`'1'`、`'1x'`、`''` 等非法值
- **THEN** 抛出 `Error('无效的周期格式')`

### Requirement: ToolDefinition 接口

系统 SHALL 在 `shared/core-types/` 中定义 `ToolDefinition` 接口和 `JSONSchema` 类型，作为所有层工具调用的统一契约。无论调用者是硬编码路由（Phase 2）还是 LLM（Phase 4），使用同一套接口定义。

```typescript
interface JSONSchema {
  type: 'object'
  properties: {
    [key: string]: {
      type: 'string' | 'number' | 'boolean' | 'array'
      description?: string
      minimum?: number
      maximum?: number
      enum?: string[]
    }
  }
  required: string[]
}

interface ToolDefinition {
  name: string
  description: string
  schema: JSONSchema
  requiredRole: 'user' | 'analyst' | 'trader' | 'admin'
  requiresConfirmation: boolean
}
```

#### 场景: ToolDefinition 包含完整字段
- **WHEN** 使用 `ToolDefinition` 类型
- **THEN** 包含 `name`（工具名）、`description`（自然语言描述）、`schema`（JSON Schema）、`requiredRole`（权限角色）、`requiresConfirmation`（确认标识）

#### 场景: JSONSchema 类型包含精度和边界条件
- **WHEN** 使用 `JSONSchema` 类型
- **THEN** 包含 `type`、`properties`（每个属性含 `type`、`description`、`minimum`、`maximum`、`enum`）、`required`

#### 场景: requiredRole 使用联合类型
- **WHEN** 设置 `requiredRole`
- **THEN** 仅允许 `'user' | 'analyst' | 'trader' | 'admin'` 四个值

### Requirement: 包导出

`@hon/edgeloop-types` SHALL 从入口导出 `ToolDefinition` 和 `JSONSchema`。

#### 场景: 导出新类型
- **WHEN** `import { ToolDefinition, JSONSchema } from '@hon/edgeloop-types'`
- **THEN** 类型可正常使用


### Requirement: One-shot 扫描契约类型导出

包 `@hon/edgeloop-types` SHALL 从入口（`one-shot.ts`）导出 `OneShotRequest`、`OneShotResult`、`OneShotMatchedSymbol`、`SignalAssessment`，作为 Scanner（`services/scanner`）与 Strategy Runner 之间一次性扫描的共享契约。类型放在 `shared` 层以避免 `apps → strategy-signal` 跨层依赖。

`SignalAssessment` SHALL 使用信号字段 `factorId` / `factorName` / `value` / `confidence` / `evidence` / `params` / `evaluatedAt`。

#### 场景: 共享契约导入
- **WHEN** `import { OneShotRequest, OneShotResult, OneShotMatchedSymbol, SignalAssessment } from '@hon/edgeloop-types'`
- **THEN** 四个类型均可正常导入，Scanner 与 Strategy Runner 共用同一份定义

#### 场景: 信号评估字段契约
- **WHEN** 构造 `SignalAssessment`
- **THEN** 必填字段为 `factorId: string`、`factorName: string`、`value: number`（连续因子值 [-1, 1]）、`confidence: number`、`evidence: string`、`params: Record<string, unknown>`、`evaluatedAt: number`（Unix ms）

#### 场景: 消费者测试 mock 与契约一致
- **WHEN** 为 Scanner 或 Strategy Runner 编写测试 mock 信号
- **THEN** mock 使用 `factorId`（而非历史字段 `ruleId`）

## 历史数据查询
与 MarketDataEvent 对称 — discriminated union，每种 type 携带自己的参数。

```typescript
interface BaseQuery {
  symbol: string
  from: number   // Unix ms
  to: number     // Unix ms
}

type HistoricalQuery =
  | BaseQuery & { type: 'candle';    interval: Interval }
  | BaseQuery & { type: 'trade';     side?: 'buy' | 'sell' }
  | BaseQuery & { type: 'quote' }
  | BaseQuery & { type: 'orderbook'; level?: 1 | 2 | 3 }
```
