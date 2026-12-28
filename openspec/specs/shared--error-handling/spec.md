---
# 注意：本 spec 的代码实现位于 data-storage 层而非 shared 层
# 代码入口：src/data-storage/sync-engine/src/http/
# 命名 `shared--error-handling` 为历史遗留，建议重命名为 `data-storage--sync-engine--error-handling`
---

# 基础设施层错误处理规范

## Purpose

为 `data-storage/sync-engine/src/http/` 提供通用错误处理能力，包括 HTTP 请求的自动重试装饰器 `withRetry`，
以及流式订阅的重连接口蓝图 `ReconnectionConfig`。目标是让数据同步适配器（OKX、TickFlow 等）的消费者
无需重复编写重试逻辑。

## 设计决策

| 决策 | 选择 | 备选方案 | 理由 |
|------|------|----------|------|
| 错误处理架构 | 装饰器模式 — `withRetry(requestFn, config)` 包装异步请求函数 | 改 `DataSourcePlugin` 接口 / 每个适配器自行实现 | 不改接口，不侵入数据源实现，消费者可选使用 |
| HTTP 重试 | `withRetry` 函数，指数退避 + 抖动 | 固定间隔 / 全在消费者层实现 | 开箱即用，统一行为 |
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
src/data-storage/sync-engine/src/http/
├── retry.ts               ← 🆕 withRetry 重试函数（指数退避 + 抖动）
├── __tests__/retry.test.ts← 🆕 重试逻辑测试
├── http-error.ts          ← HTTP 错误类（含 status, headers）
├── utils.ts               ← sleep 等工具函数
```

当前已实现：
- `retry.ts` — `withRetry<T>(requestFn, config)` 通用重试执行器
- `__tests__/retry.test.ts` — 完整重试行为测试

待实现：
- `ReconnectionConfig` 接口与默认值（移至 `shared/` 层或等 WebSocket 实现时引入）

## retry.ts 详细设计（当前实现）

### 导出类型与函数

```ts
/** 重试配置 */
export interface RetryConfig {
  /** 最大重试次数（默认 3）。0 = 不重试 */
  maxRetries: number
  /** 初始退避延迟 ms（默认 1000） */
  baseDelayMs?: number
  /** 最大退避延迟 ms（默认 30000） */
  maxDelayMs?: number
}

/**
 * 带指数退避 + 抖动的重试执行器。
 * 对可重试错误（429、5xx、网络层错误）自动重试，
 * 4xx（除 429）直接抛出。
 * 429 错误优先读取 Retry-After 响应头。
 *
 * @param requestFn - 返回 Promise 的请求函数
 * @param config - 重试配置
 * @returns 请求成功的结果
 * @throws 重试耗尽后抛出最后一次错误
 *
 * @example
 * ```ts
 * const data = await withRetry(
 *   () => client.getKlines(query),
 *   { maxRetries: 5, baseDelayMs: 1000 },
 * )
 * ```
 */
export async function withRetry<T>(
  requestFn: () => Promise<T>,
  config: RetryConfig,
): Promise<T>
```

### 可重试错误判断

```ts
function isRetryable(err: unknown): boolean {
  if (err instanceof HttpError) {
    // 429 和 5xx 可重试，4xx（除 429）不可重试
    return err.status === 429 || err.status >= 500
  }
  // 网络层错误统一视为可重试
  return true
}
```

### 指数退避算法

每次重试延迟为 `baseDelay × 2^attempt`（0-indexed），上限 `maxDelayMs`（默认 30s），叠加 ±25% 随机抖动防止惊群效应。

429 错误优先读取 `Retry-After` 响应头。

| 重试次数 | 延迟 (baseDelay=1000) |
|:--------:|:---------------------:|
| 第 1 次 | ~1000ms（±25% 抖动） |
| 第 2 次 | ~2000ms（±25% 抖动） |
| 第 3 次 | ~4000ms（±25% 抖动） |
| ... | ... |

### 使用示例

适配器中使用：

```ts
import { withRetry, type RetryConfig } from '../../http/retry'

const klines = await withRetry(
  () => client.getKlines({ symbol, interval, from, to }),
  { maxRetries: 5, baseDelayMs: 1000 },
)
```

## reconnection.ts（蓝图 — 待实现）

### 设计意图

当 `market-interface/ws-subscription/` 实现实时行情订阅后，`ReconnectionConfig` 将作为 WebSocket 断线重连的配置接口。当前仅在 spec 层面定义，代码层尚未落地。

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

## 测试计划（retry.test.ts）

| 测试场景 | 验证点 |
|----------|--------|
| `withRetry` 成功 | 第 1 次直接返回，无额外延迟 |
| `withRetry` 可重试后成功 | 前 n-1 次失败，第 n 次成功，返回正确值 |
| `withRetry` 重试耗尽 | 超出 maxRetries，抛出最后的错误 |
| `withRetry` 不可重试错误（4xx） | 直接抛出，不重试 |
| `withRetry` 指数退避延迟 | 验证每次等待时间符合 `baseDelay × 2^attempt` |
| `withRetry` 429 Retry-After | 读取响应头中的重试等待时间 |
| `withRetry` 抖动范围 | 验证延迟在 ±25% 范围内 |
| `withRetry` maxRetries=0 | 不重试，仅尝试一次 |

## 与现有代码的关系

### 数据源适配器中的使用

`withRetry` 已用于以下数据源适配器：

- `src/data-storage/sync-engine/src/sources/okx/client.ts` — HTTP 请求
- `src/data-storage/sync-engine/src/sources/tickflow/client.ts` — HTTP 请求

### 前端独立重试

`src/apps/dashboard/web/src/api/scan.ts` 中有独立的前端 `withRetry` 实现，与后端无关，保持独立。

## Requirements

### Requirement: HTTP 请求指数退避重试

`withRetry(requestFn, config)` SHALL 对可重试错误自动重试：`HttpError` 的 429/5xx 与网络层错误可重试，4xx（除 429）直接抛出。每次重试延迟 SHALL 为 `baseDelay × 2^attempt` 并叠加 ±25% 随机抖动，上限 `maxDelayMs`（默认 30000ms）；`maxRetries` 默认 3（0 表示不重试），429 SHALL 优先读取 `Retry-After` 响应头。重试耗尽后 SHALL 抛出最后一次错误。

#### Scenario: 可重试错误后成功
- **WHEN** 请求前 n-1 次失败且第 n 次成功，且失败为 429/5xx 或网络错误
- **THEN** `withRetry` 按指数退避等待后返回成功结果

#### Scenario: 不可重试的 4xx 错误
- **WHEN** 请求返回状态码 400/404 等不可重试的 4xx
- **THEN** `withRetry` 不重试并直接抛出该错误

#### Scenario: 重试耗尽
- **WHEN** 连续失败次数超过 `maxRetries`
- **THEN** `withRetry` 抛出最后一次错误

#### Scenario: maxRetries 为 0
- **WHEN** 配置 `maxRetries: 0`
- **THEN** 仅尝试一次，不重试

## 未完成项

- WebSocket 重连的实际 RxJS `retryWhen` 集成 — 待 `market-interface/ws-subscription/` 实现后接力
- `ReconnectionConfig` 类型与默认值提取为独立文件 — 当前仅在 spec 层面定义
