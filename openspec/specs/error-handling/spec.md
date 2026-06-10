# 基础设施层错误处理规范

## 概述

为 `packages/market-data/` 提供通用错误处理能力，包括 REST 调用的自动重试装饰器，
以及流式订阅的重连接口蓝图。目标是让 plugin 的消费者（scanner、agent 等）
无需重复编写重试逻辑。

## 设计决策

| 决策 | 选择 | 备选方案 | 理由 |
|------|------|----------|------|
| 错误处理架构 | 装饰器模式 — `withRetry(plugin)` 包装插件实例 | 改 `DataSourcePlugin` 接口 / 每个插件自行实现 | 不改接口，不侵入插件实现，消费者可选使用 |
| REST 重试 | `withRetry` 装饰器，指数退避 | 固定间隔 / 全在消费者层实现 | 开箱即用，统一行为 |
| 流式重连 | 定义 `ReconnectionConfig` 接口（蓝图），不实现逻辑 | 立即实现 RxJS retryWhen | WebSocket subscribe 尚未实现，无落地载体 |
| 可重试错误判断 | 默认策略（HTTP 5xx + 网络错误），允许自定义 `isRetryable` | 仅默认策略 / 仅完全自定义 | 开箱即用 + 灵活适配 |
| 包装对象与源对象 | 代理对象保持 `id`、`connect()`、`disconnect()` 透传 | 深拷贝 / 修改原对象 | 消费者无感，identity 不丢失 |

## 不做的范围

- 不改动 `DataSourcePlugin` 接口（`plugin.ts`）
- 不改动 `Registry` 类（`registry.ts`）
- 不实现实际 WebSocket 重连循环（等 subscribe 实现后接力）
- 不涉及两个现有插件（tickflow / okx）的内部修改

## 产出物

```
packages/market-data/src/
├── index.ts               ← 新增导出
├── retry.ts               ← 🆕 withRetry 装饰器 + withRetryFn 工具函数
├── retry.test.ts          ← 🆕 测试
├── reconnection.ts        ← 🆕 ReconnectionConfig 接口 + 默认值
├── reconnection.test.ts   ← 🆕 类型与默认值测试
├── plugin.ts              ← 不改
└── registry.ts            ← 不改
```

## retry.ts 详细设计

### 导出类型与函数

```ts
/** 重试配置 */
export interface RetryOptions {
  /** 最大重试次数，默认 2 */
  maxRetries?: number
  /** 基础延迟 (ms)，默认 1000 */
  baseDelay?: number
  /**
   * 自定义可重试判断函数。
   * 默认：错误消息匹配 HTTP 5xx 或网络错误关键词。
   */
  isRetryable?: (error: Error) => boolean
}

/**
 * 通用重试执行器。
 * 对可重试错误进行指数退避重试，达到 maxRetries 后抛出。
 * 不可重试错误直接抛出，不重试。
 *
 * @param fn - 要执行的异步函数
 * @param options - 重试配置
 * @returns 函数执行成功时的返回值
 * @throws 当重试耗尽或遇到不可重试错误时抛出
 */
export function withRetryFn<T>(
  fn: () => Promise<T>,
  options?: RetryOptions,
): Promise<T>

/**
 * 为 DataSourcePlugin 的 REST 方法包裹重试能力。
 *
 * 重试的方法：
 * - fetchHistorical() — 幂等的历史数据查询
 * - availableSymbols() — 幂等的标的查询
 *
 * 不重试的方法（透传原调用）：
 * - connect(), disconnect() — 配置错误不应静默重试
 * - subscribe(), unsubscribe() — 由 ReconnectionConfig 蓝图处理
 *
 * @param plugin - 被包装的插件实例
 * @param options - 重试配置
 * @returns 具有重试能力的 DataSourcePlugin 包装对象
 */
export function withRetry(
  plugin: DataSourcePlugin,
  options?: RetryOptions,
): DataSourcePlugin
```

### 默认可重试判断

```ts
function defaultIsRetryable(error: Error): boolean {
  const message = error.message
  // HTTP 5xx
  if (/5\d{2}/.test(message)) return true
  // 网络错误（fetch failed、ECONNRESET、ECONNREFUSED 等）
  if (/fetch failed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|ENETUNREACH|network error|TLS 握手失败|代理连接失败/i.test(message)) return true
  return false
}
```

### 指数退避算法

每次重试延迟为 `baseDelay × 2^attempt`（0-indexed）。

| 重试次数 | 延迟 (baseDelay=1000) |
|:--------:|:---------------------:|
| 第 1 次 | 1000ms |
| 第 2 次 | 2000ms |
| 第 3 次 | 4000ms |
| ... | ... |

### 包装对象行为

```
调用方                                  包装对象                               原插件
───────                                ────────                               ──────
plugin.fetchHistorical()  ──→  withRetry(plugin).fetchHistorical()
                                    │
                                    ├── 用 withRetryFn 包装原 fetchHistorical()
                                    │    ← 失败则指数退退重试
                                    │
                                    └── 返回结果

plugin.connect()  ──→  withRetry(plugin).connect()
                                    │
                                    └── 直接调用 plugin.connect()（不重试）

plugin.id  ──→  withRetry(plugin).id  → 返回 plugin.id（透传）
```

## reconnection.ts 详细设计

### 导出类型

```ts
/** 流式重连配置 */
export interface ReconnectionConfig {
  /** 最大重连次数，默认 3 */
  maxRetries: number
  /** 基础延迟 (ms)，默认 1000 */
  baseDelay: number
  /** 是否启用指数退避，默认 true */
  exponentialBackoff: boolean
  /**
   * 自定义判断：给定错误是否应触发重连。
   * 默认：网络错误 + WebSocket 非正常关闭。
   */
  shouldReconnect?: (error: unknown) => boolean
}

/** 默认重连配置 */
export const DEFAULT_RECONNECTION_CONFIG: ReconnectionConfig
```

### 蓝图说明

`ReconnectionConfig` 当前仅为接口定义（类型 + 默认值），供后续 WebSocket subscribe 实现时

```ts
// 未来在插件 subscribe() 中使用示例：
subscribe(symbol): Observable<MarketDataEvent> {
  return new Observable((subscriber) => {
    const ws = new WebSocket(this.wsUrl(symbol))
    ws.onmessage = (event) => { /* ... */ }
    ws.onerror = (err) => subscriber.error(err)
  }).pipe(
    retryWhen(errors =>
      errors.pipe(
        zipWith(range(1, this.reconnectConfig.maxRetries + 1)),
        mergeMap(([error, attempt]) => {
          if (!this.reconnectConfig.shouldReconnect?.(error)) throw error
          const delay = this.reconnectConfig.exponentialBackoff
            ? this.reconnectConfig.baseDelay * Math.pow(2, attempt)
            : this.reconnectConfig.baseDelay
          return timer(delay)
        }),
      ),
    ),
  )
}
```

## index.ts 导出

```ts
export { withRetry, withRetryFn } from './retry'
export type { RetryOptions } from './retry'
export { DEFAULT_RECONNECTION_CONFIG } from './reconnection'
export type { ReconnectionConfig } from './reconnection'
```

## 测试计划

### retry.test.ts

| 测试场景 | 验证点 |
|----------|--------|
| `withRetryFn` 成功 | 第 1 次直接返回，无额外延迟 |
| `withRetryFn` 可重试后成功 | 前 n-1 次失败，第 n 次成功，返回正确值 |
| `withRetryFn` 重试耗尽 | 超出 maxRetries，抛出最后的错误 |
| `withRetryFn` 不可重试错误 | 直接抛出，不重试 |
| `withRetryFn` 指数退避延迟 | 验证每次等待时间为 `baseDelay × 2^attempt` |
| `withRetry` 包装 — id 透传 | 包装对象的 id 等于原插件 id |
| `withRetry` 包装 — connect 透传 | connect 调用原插件 connect |
| `withRetry` 包装 — disconnect 透传 | disconnect 调用原插件 disconnect |
| `withRetry` 包装 — subscribe 透传 | subscribe 调用原插件 subscribe |
| `withRetry` 包装 — fetchHistorical 重试 | fetchHistorical 失败后自动重试 |
| `withRetry` 包装 — 自定义 isRetryable | 传入自定义判断函数，生效 |

### reconnection.test.ts

| 测试场景 | 验证点 |
|----------|--------|
| 默认配置值 | `DEFAULT_RECONNECTION_CONFIG` 各字段值正确 |
| 类型约束 | 接受合法配置，拒绝非法字段类型 |

## 与现有代码的关系

### 现有 scanner 层的重试

- `apps/scanner/server/scanner-service.ts` 中的 `fetchWithRetry` — 与基础设施层 `withRetry` 功能重叠，后续可逐步迁移
- `apps/scanner/web/src/api/scan.ts` 中的 `withRetry` — 前端重试，与后端无关，保持独立

本次不要求立即迁移现有 scanner 代码，只需确保 `packages/market-data/src/retry.ts` 的 `withRetry` 开箱可用即可。

## 未完成项

- WebSocket 重连的实际 RxJS `retryWhen` 集成 — 待 subscribe() 实现后接力
