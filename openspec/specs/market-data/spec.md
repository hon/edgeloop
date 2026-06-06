# 市场数据包规范

## 概述
市场数据聚合层。通过插件架构将各数据源的数据统一为标准格式（`@hon/trading-agents-types`）。

## 数据流
```
市场数据源（如 Alpaca）
        │
        ▼
  ┌──────────┐
  │  插件     │  将数据源特有格式 → MarketDataEvent
  └─────┬────┘
        │
  ┌─────▼──────┐
  │  Registry  │  插件 ID → 插件实例映射
  └─────┬──────┘
        │
  ┌─────▼──────────┐
  │  消费者         │
  │  (agent/server)│
  └────────────────┘
```

## 插件接口
每个插件是一个独立模块，用于桥接一个数据源。

```typescript
interface DataSourcePlugin {
  // 元信息
  id: string
  availableSymbols(): Promise<SymbolDescriptor[]>

  // 生命周期
  connect(config: Record<string, unknown>): Promise<void>
  disconnect(): Promise<void>

  // 流式数据 — RxJS Observable
  subscribe(symbol: string): Observable<MarketDataEvent>
  unsubscribe(symbol: string): void

  // 历史数据拉取 — 使用 HistoricalQuery discriminated union
  fetchHistorical(query: HistoricalQuery): Promise<MarketDataEvent[]>
}
```

关键设计决策：
- `fetchHistorical` 接收 `HistoricalQuery`（discriminated union），不引用具体载荷类型
- 新增数据类型只需扩展 `MarketDataEvent` + `HistoricalQuery`；插件接口无需改动
- `subscribe` 返回 `Observable<MarketDataEvent>`，消费者在调用处按 `type` 收窄

## 注册机制
基于声明的插件注册。

```typescript
import { registry } from '@hon/trading-agents/market-data'
import { AlpacaPlugin } from '@hon/trading-agents/market-data-plugin-alpaca'

registry.register('alpaca', new AlpacaPlugin())

// 使用
registry.availablePlugins()    // ['alpaca']
const source = registry.create('alpaca', { apiKey: '...' })
// create() 内部自动调用 connect()
```

- `register(id, plugin)` — 注册插件类/工厂
- `create(id, config)` — 实例化并连接

## 流式数据
- 使用 RxJS `Observable<MarketDataEvent>`
- 单个插件实例管理一个数据源的一个连接
- 默认：1 个连接 = N 个交易对（多路复用）
- 特殊情况（如某些 API 需要每个交易对一个连接）：在插件内部处理，对消费者透明

## 错误处理
（待定）
- 重连策略
- 限流处理
- 数据断层检测
- 优雅降级（如 WebSocket 断开时回退到 REST 轮询）

## 配置
（待定）
- 通过环境变量传入凭证
- 插件特定配置在 `create()` 时合并传入

## 新增需求

### 需求: 包导出结构

包 `@hon/trading-agents/market-data` SHALL 通过单一入口 `index.ts` 导出以下内容：

- `DataSourcePlugin` 接口
- `registry` 实例（单例）
- `createSource()` 便捷函数（封装 `registry.create()` 调用）

### 需求: RxJS 依赖

`rxjs` SHALL 声明为 `peerDependency`，避免 consumer 项目中多份 RxJS 实例冲突。

#### 场景: consumer 编译通过
- **WHEN** consumer 项目依赖 `@hon/trading-agents/market-data` 并导入
- **THEN** consumer 项目中已有的 `rxjs` 实例被复用
