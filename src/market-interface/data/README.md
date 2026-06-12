# @hon/trading-agents/market-data

市场数据核心包。定义 `DataSourcePlugin` 接口和注册中心，是统一接入多数据源的抽象层。

## 快速开始

```ts
import { registry, createSource } from '@hon/trading-agents/market-data'
import { OkxPlugin } from '@hon/trading-agents/market-data-okx-plugin'

// 注册插件
registry.register('okx', new OkxPlugin({ apiKey: '...', secretKey: '...', passphrase: '...' }))

// 获取数据源实例
const source = createSource('okx', {})

// 查询历史 K 线
const candles = await source.fetchHistorical({
  type: 'candle',
  symbol: 'OKX:BTC-USDT',
  interval: '1h',
  from: 1700000000000,
  to: 1700086400000,
})
```

## API 概览

### `DataSourcePlugin` 接口

所有数据源插件必须实现的接口，包含 6 个方法：

| 方法 | 说明 |
|------|------|
| `connect(config)` | 建立连接（HTTP 客户端 / 数据库等） |
| `disconnect()` | 断开连接，释放资源 |
| `availableSymbols()` | 获取该数据源支持的全部交易对 |
| `subscribe(symbol)` | 订阅实时市场数据，返回 `Observable<MarketDataEvent>` |
| `unsubscribe(symbol)` | 取消实时订阅 |
| `fetchHistorical(query)` | 查询历史市场数据 |

### `Registry`

插件注册中心，单例模式管理所有数据源插件实例。

```ts
registry.register(id, plugin)    // 注册插件，重复 ID 会抛错
registry.create(id, config)      // 获取已注册的插件实例
registry.availablePlugins()      // 列出所有已注册的插件 ID
```

### 工具函数

- `createSource(id, config)` — 从全局注册中心获取数据源的便捷函数（等同于 `registry.create()`）
- `withRetry(plugin, options?)` — 为插件的 `fetchHistorical()` 和 `availableSymbols()` 包裹指数退避重试能力
- `withRetryFn(fn, options?)` — 通用重试执行器
- `DEFAULT_RECONNECTION_CONFIG` — 默认重连配置（`maxRetries: 3`, `baseDelay: 1000`, 指数退避）

### 核心类型

- `DataSourcePlugin` — 插件接口
- `RetryOptions` — 重试配置（`maxRetries`, `baseDelay`, `isRetryable`）
- `ReconnectionConfig` — 流式重连配置蓝图

## 关联文档

- [市场数据包设计规范](../../../openspec/specs/market-interface--data/spec.md)
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
