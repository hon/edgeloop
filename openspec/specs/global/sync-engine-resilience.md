# 同步引擎弹性增强（Sync Engine Resilience Enhancement）

> 最后更新: 2026-06-12 | 状态: 设计评估中 | 版本: v2.0（重构为通用方案）

---

## 1. 背景

当前 sync-engine 有两个活跃数据源（OKX / TickFlow），以及未来规划中的更多数据源（FutureAdapter 等）。两个现有数据源存在共享的弹性短板：

| 维度 | OKX（Crypto） | TickFlow（A 股） |
|------|---------------|-------------------|
| **HTTP 传输** | 原始 socket + keep-alive 代理隧道 | `fetch()` API |
| **重试机制** | ❌ 无 | ❌ 无 |
| **客户端限速** | ❌ 无（OKX 公开接口 20次/2s） | ❌ 无（TickFlow 约 60次/分钟） |
| **检查点持久化** | ⚠️ 仅 `syncExchange` 结束时保存 | ⚠️ 仅 `syncExchange` 结束时保存 |
| **批量查询** | 部分支持（单接口多 instId） | ✅ 完全支持（`/v1/klines/batch`） |
| **单个错误蔓延** | 单标的失败不中断其他 | 单标的失败不中断其他 |

此外，TickFlow A 股同步存在以下数据源特定问题：

| 问题 | 影响 |
|------|------|
| **无重试机制** | API 限流 (429)、服务器错误 (5xx)、网络抖动直接导致同步失败 |
| **无客户端限速** | 并发请求数无法感知 API 限流配额 |
| **Symbol 后缀硬编码** | `tickflow-adapter.ts` 硬写 `.SH`，深交所/北交所标的查询将失败 |
| **`amount` 字段写死为 0** | TickFlow API 实际返回成交额，但 mapper 中丢弃了该数据 |
| **单标的串行翻页** | 5000 只标的逐个翻页，耗时长、限流压力大 |

本方案将弹性能力提炼为**共享基础设施**，同时保留各数据源的**专项修复**，分阶段推广到所有 SyncSource。

---

## 2. 设计目标

1. **容错弹性**：网络抖动、API 限流、临时中断场景下自动恢复，不丢数据
2. **断点续传**：任意时刻中断后重跑，自动跳过已同步完成的部分
3. **可配置**：重试次数、限速阈值由用户按自身 API 套餐调整，按交易所独立配置
4. **性能优化**：利用批量接口大幅减少请求次数（源支持时启用）
5. **通用架构**：共享基础设施不绑定特定数据源，新接入数据源零成本获得弹性能力
6. **数据完整性**：各数据源特定字段（A 股 amount/suffix、Crypto quoteVolume 等）正确采集

---

## 3. 架构总览

```
┌──────────────────────────────────────────────────────────────────┐
│                    同步引擎弹性增强 — 分层架构                       │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │              共享基础设施层（sync-engine 核心新增）          │ │
│  │  src/data-storage/sync-engine/src/http/                    │ │
│  │  ├── retry.ts        ← withRetry() / RetryConfig           │ │
│  │  ├── rate-limit.ts   ← TokenBucket / RateLimitConfig       │ │
│  │  └── http-error.ts   ← HttpError（携带 status + headers）   │ │
│  └────────────────────────────────────────────────────────────┘ │
│                              │                                   │
│              ┌───────────────┼───────────────┐                   │
│              ▼               ▼               ▼                   │
│  ┌──────────────────┐ ┌──────────────┐ ┌──────────────┐         │
│  │   TickFlowClient  │ │  OkxClient   │ │ FutureClient  │        │
│  │   接入 withRetry  │ │ 接入重试/限速│ │  自动继承    │        │
│  │   + TokenBucket   │ │  (Phase 4+)  │ │              │        │
│  └────────┬─────────┘ └──────┬───────┘ └──────┬───────┘         │
│           ▼                  ▼                 ▼                 │
│  ┌──────────────────┐ ┌──────────────┐ ┌──────────────┐         │
│  │  TickFlowAdapter  │ │  OkxAdapter  │ │ FutureAdapter │        │
│  │  + 后缀/amount    │ │  (无需专项)  │ │              │        │
│  │  + fetchKlines    │ │              │ │              │        │
│  │    Batch          │ │              │ │              │        │
│  └────────┬─────────┘ └──────┬───────┘ └──────┬───────┘         │
│           └──────────────────┼────────────────┘                  │
│                              ▼                                   │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │               SyncManager（检查点增强）                      │ │
│  │  src/data-storage/sync-engine/src/sync-manager.ts           │ │
│  │  ├── syncExchangeBatch()  ← 批量回填模式（新增）             │ │
│  │  ├── syncSymbol()         ← 每页立即 state.save()           │ │
│  │  └── run()                ← 批量/单标的模式自动选择          │ │
│  └────────────────────────────────────────────────────────────┘ │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

**变更范围**：共享基础设施新增 3 个文件，TickFlow 源 3 个文件增强，SyncManager 1 个文件增强，OKX 源 1 个文件接入。不涉及架构重构。

---

## 4. 详细设计

### 4.1 共享基础设施：HTTP 弹性层

#### 4.1.1 HttpError — 携带状态码的请求错误

```typescript
// src/data-storage/sync-engine/src/http/http-error.ts（新增）

/**
 * 携带 HTTP 状态码和响应头的请求错误。
 *
 * 重试逻辑通过 status 判断是否可重试，通过 headers 读取 Retry-After。
 */
export class HttpError extends Error {
  /** HTTP 状态码 */
  readonly status: number
  /** 响应头（小写 key） */
  readonly headers: Record<string, string>
  /** 响应体文本（如有） */
  readonly body?: string

  constructor(
    message: string,
    status: number,
    headers: Record<string, string>,
    body?: string,
  ) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.headers = headers
    this.body = body
  }
}
```

#### 4.1.2 RetryConfig 与 withRetry

```typescript
// src/data-storage/sync-engine/src/http/retry.ts（新增）

/**
 * 重试配置。
 *
 * maxRetries=0 表示仅尝试一次（不重试）。
 * maxRetries=3 表示初次 + 最多 3 次重试 = 共 4 次尝试。
 */
export interface RetryConfig {
  /** 最大重试次数（默认 3）。0 = 不重试 */
  maxRetries: number
  /** 初始退避延迟 ms（默认 1000） */
  baseDelayMs?: number
  /** 最大退避延迟 ms（默认 30000） */
  maxDelayMs?: number
}

/**
 * 是否可重试的错误类型。
 *
 * @param err - 捕获的错误对象
 */
function isRetryable(err: unknown): boolean {
  if (err instanceof HttpError) {
    // 429 和 5xx 可重试，4xx（除 429）不可重试
    return err.status === 429 || err.status >= 500
  }
  // 网络层错误（ECONNRESET、ETIMEDOUT 等）统一视为可重试
  return true
}

/**
 * 指数退避 + 随机抖动计算。
 *
 * @param attempt - 当前重试次数（0-based）
 * @param baseMs - 基础延迟 ms
 * @param maxMs - 延迟上限 ms
 */
function calculateBackoff(attempt: number, baseMs: number, maxMs: number): number {
  const delay = Math.min(baseMs * Math.pow(2, attempt), maxMs)
  // ±25% 随机抖动，防止惊群效应
  const jitter = delay * (0.75 + Math.random() * 0.5)
  return Math.round(jitter)
}

/**
 * 带指数退避重试的请求包装器。
 *
 * @example
 * ```ts
 * const data = await withRetry(
 *   () => client.getKlines(query),
 *   { maxRetries: 5, baseDelayMs: 1000 },
 * )
 * ```
 *
 * @param requestFn - 返回 Promise 的请求函数
 * @param config - 重试配置
 * @returns 请求成功的结果
 * @throws 重试耗尽后抛出最后一次错误
 */
export async function withRetry<T>(
  requestFn: () => Promise<T>,
  config: RetryConfig,
): Promise<T> {
  const maxAttempts = config.maxRetries + 1 // 初次 + N 次重试
  const baseDelay = config.baseDelayMs ?? 1000
  const maxDelay = config.maxDelayMs ?? 30000
  let lastError: Error | undefined

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await requestFn()
    } catch (err) {
      lastError = err as Error
      if (!isRetryable(err)) throw err
      // 最后一次尝试失败，不再等待直接抛出
      if (attempt === maxAttempts - 1) throw err
      const delay = calculateBackoff(attempt, baseDelay, maxDelay)
      await sleep(delay)
    }
  }
  // 理论上不可达（循环内已处理所有路径），保留作为防御性兜底
  throw lastError!
}
```

**可重试的判断逻辑**：

| 条件 | 是否重试 | 说明 |
|------|---------|------|
| `HttpError.status === 429` | ✅ | 优先读 `Retry-After` 头，否则按退避算法 |
| `HttpError.status >= 500` | ✅ | 服务器临时错误 |
| 网络层错误（非 HttpError） | ✅ | `ECONNRESET`、`ETIMEDOUT`等 |
| `HttpError.status` 为 4xx（除 429） | ❌ | 400/401/403/404 参数/鉴权错误 |

**429 Retry-After 处理**（在 `calculateBackoff` 中增强）：

```typescript
function get429Delay(lastError: unknown, attempt: number, baseMs: number, maxMs: number): number {
  if (lastError instanceof HttpError && lastError.status === 429) {
    const retryAfter = lastError.headers['retry-after']
    if (retryAfter) {
      const seconds = Number.parseInt(retryAfter, 10)
      if (!Number.isNaN(seconds)) return seconds * 1000
    }
  }
  return calculateBackoff(attempt, baseMs, maxMs)
}
```

#### 4.1.3 TokenBucket — 可配置客户端限速

```typescript
// src/data-storage/sync-engine/src/http/rate-limit.ts（新增）

/** 限速配置 */
export interface RateLimitConfig {
  /** 每分钟最大请求数 */
  perMinute: number
}

/**
 * 令牌桶限速器。
 *
 * 以固定速率填充令牌，消费前先检查是否有可用令牌。
 * 无令牌时等待至下一个令牌生成。
 *
 * @example
 * ```ts
 * const bucket = new TokenBucket({ perMinute: 60 })
 * await bucket.consume() // 等待（如需要）后消费 1 个令牌
 * ```
 */
export class TokenBucket {
  private tokens: number
  private lastRefill: number
  private readonly capacity: number
  private readonly fillRate: number // tokens per millisecond

  constructor(config: RateLimitConfig) {
    this.capacity = config.perMinute
    this.fillRate = config.perMinute / 60_000 // tokens/ms
    this.tokens = this.capacity
    this.lastRefill = Date.now()
  }

  /**
   * 消费 1 个令牌。如当前无可用令牌，等待至下一个令牌生成后消费。
   *
   * 睡眠返回后会重新填充令牌，确保睡眠期间生成的令牌被计入。
   */
  async consume(count = 1): Promise<void> {
    this.refill()
    if (this.tokens >= count) {
      this.tokens -= count
      return
    }
    // 等待剩余所需令牌
    const deficit = count - this.tokens
    const waitMs = Math.ceil(deficit / this.fillRate)
    await sleep(waitMs)
    // ★ 关键：睡眠后重新填充，计入睡眠期间累积的令牌
    this.refill()
    this.tokens -= count
  }

  private refill(): void {
    const now = Date.now()
    const elapsed = now - this.lastRefill
    const newTokens = elapsed * this.fillRate
    this.tokens = Math.min(this.capacity, this.tokens + newTokens)
    this.lastRefill = now
  }
}
```

限速器在各 Client 的请求入口处调用 `this.bucket.consume()`，**重试也消耗 token**，防止重试风暴击穿限流。

---

### 4.2 数据源专项：TickFlow 修复

所有 TickFlow 专项变更集中在 `src/data-storage/sync-engine/src/sources/tickflow/` 目录下。

#### 4.2.1 TickFlowClient 接入弹性层

```typescript
// client.ts — 修改 request() 方法

import { withRetry, type RetryConfig } from '../../http/retry'
import { TokenBucket, type RateLimitConfig } from '../../http/rate-limit'
import { HttpError } from '../../http/http-error'

export class TickFlowClient {
  private bucket?: TokenBucket

  constructor(config: TickFlowClientConfig) {
    this.baseUrl = config.baseUrl ?? 'https://api.tickflow.org'
    this.apiKey = config.apiKey
    this.retryConfig = {
      maxRetries: config.maxRetries ?? 3,
      baseDelayMs: config.baseDelayMs,
      maxDelayMs: config.maxDelayMs,
    }
    if (config.rateLimitPerMin) {
      this.bucket = new TokenBucket({ perMinute: config.rateLimitPerMin })
    }
  }

  private async request<T>(
    path: string,
    params?: Record<string, string | number | undefined>,
  ): Promise<T> {
    return withRetry(async () => {
      // 限速：消费令牌（重试也会再次消费）
      if (this.bucket) await this.bucket.consume()

      const url = new URL(path, this.baseUrl)
      if (params) {
        for (const [key, value] of Object.entries(params)) {
          if (value !== undefined) url.searchParams.set(key, String(value))
        }
      }
      const headers: Record<string, string> = {}
      if (this.apiKey) headers['x-api-key'] = this.apiKey

      const res = await fetch(url.toString(), { headers })

      // 收集响应头
      const resHeaders: Record<string, string> = {}
      res.headers.forEach((v, k) => { resHeaders[k.toLowerCase()] = v })

      if (!res.ok) {
        let body: string | undefined
        try { body = await res.text() } catch {}
        throw new HttpError(
          `TickFlow API error: ${res.status} ${res.statusText}`,
          res.status,
          resHeaders,
          body,
        )
      }
      return res.json() as Promise<T>
    }, this.retryConfig)
  }
}
```

#### 4.2.2 Symbol 后缀自动识别（修复版）

```typescript
// src/data-storage/sync-engine/src/sources/tickflow/stock-code-utils.ts（新增）

/**
 * 根据 A 股证券代码自动识别交易所后缀。
 *
 * 上交所: 60xxxx（主板）、68xxxx（科创板）
 * 深交所: 00xxxx（主板）、30xxxx（创业板）
 * 北交所: 4xxxxx、8xxxxx
 *
 * @param symbol - 六位证券代码（如 '600519'）
 * @returns 带交易所后缀的完整代码（如 '600519.SH'）
 * @example
 * ```ts
 * getAStockSuffix('600519')  // '600519.SH'
 * getAStockSuffix('300750')  // '300750.SZ'
 * getAStockSuffix('831445')  // '831445.BJ'
 * getAStockSuffix('430047')  // '430047.BJ'
 * getAStockSuffix('688981.SH') // '688981.SH'（已带后缀则不处理）
 * ```
 */
export function getAStockSuffix(symbol: string): string {
  if (symbol.includes('.')) return symbol

  // 上交所: 60xxxx, 68xxxx
  if (/^(60|68)/.test(symbol)) return `${symbol}.SH`

  // 深交所: 00xxxx, 30xxxx
  if (/^(00|30)/.test(symbol)) return `${symbol}.SZ`

  // 北交所: 4xxxxx, 8xxxxx
  if (/^(4|8)/.test(symbol)) return `${symbol}.BJ`

  // 无法识别则保底 SH（保持向后兼容）
  return `${symbol}.SH`
}
```

> **注意**：`/^(60|68)/` 涵盖上交所全部代码段（600-605、688-689），`/^(00|30)/` 涵盖深交所全部（000-004、300-301），`/^(4|8)/` 涵盖北交所新老三板代码。相比旧版 `600|601|603|605|688` 的枚举式正则，新的前缀式正则更简洁且不会遗漏新增代码段。

#### 4.2.3 Amount 字段修复

```typescript
// mappers.ts — compactKlineToRows()

export function compactKlineToRows(data: CompactKlineData, interval: string): ARawRow[] {
  const result: ARawRow[] = []
  for (let i = 0; i < data.timestamp.length; i++) {
    result.push({
      timestampStart: data.timestamp[i],
      dateClosed: new Date(data.timestamp[i]).toISOString().slice(0, 10),
      open: data.open[i],
      high: data.high[i],
      low: data.low[i],
      close: data.close[i],
      volume: data.volume[i],
      amount: data.amount?.[i] ?? 0,  // ← 修复：API 实际返回 amount，不再丢弃
      adjustFlag: 'none',
      changeRatio: null,
      turnoverRate: null,
      tradeDays: null,
    })
  }
  return result
}
```

#### 4.2.4 TickFlowAdapter 集成修复

```typescript
// tickflow-adapter.ts — 集成后缀自动识别和 amount 修复

import { getAStockSuffix } from './stock-code-utils'

export class TickFlowAdapter implements SyncSource {
  // ...

  async fetchKlines(
    symbol: string,
    interval: string,
    from: number,
    to: number,
  ): Promise<ARawRow[]> {
    const fullSymbol = getAStockSuffix(symbol)
    const data = await this.client.getKlines({
      symbol: fullSymbol,
      period: interval,
      from,
      to,
    })
    return compactKlineToRows(data, interval)
  }
}
```

#### 4.2.5 TickFlowClient 批量查询（新增）

```typescript
// types.ts — 新增

/** 批量 K 线查询结果（列式紧凑格式） */
export interface KlinesBatchResult {
  [symbol: string]: CompactKlineData
}
```

```typescript
// client.ts — 新增方法

/**
 * 批量查询多个标的的历史 K 线。
 *
 * @param symbols - 证券代码列表（带交易所后缀）
 * @param period - K 线周期
 * @param options - 可选查询参数
 * @returns 每个标的的紧凑格式 K 线数据
 */
async getKlinesBatch(
  symbols: string[],
  period: string,
  options?: { count?: number; startTime?: number; endTime?: number; adjust?: string },
): Promise<KlinesBatchResult> {
  const res = await this.request<{ data: KlinesBatchResult }>('/v1/klines/batch', {
    symbols: symbols.join(','),
    period,
    count: options?.count,
    start_time: options?.startTime,
    end_time: options?.endTime,
    adjust: options?.adjust,
  })
  return res.data
}
```

#### 4.2.6 TickFlowAdapter 批量查询接口

```typescript
// tickflow-adapter.ts — 实现 SyncSource.fetchKlinesBatch（可选方法）

/**
 * 批量拉取多个标的的 K 线数据。
 *
 * 仅在 TickFlow adapter 中实现，不支持批量查询的数据源不提供此方法。
 * SyncManager 通过 feature detection（`'fetchKlinesBatch' in source`）判断是否走批量模式。
 *
 * @param symbols - 证券代码列表（不含交易所后缀）
 * @param interval - K 线周期
 * @param options - 可选查询参数（from、to、count、adjust）
 * @returns 每个标的的 ARawRow 数组映射
 */
async fetchKlinesBatch(
  symbols: string[],
  interval: string,
  options?: { from?: number; to?: number; count?: number; adjust?: string },
): Promise<Record<string, ARawRow[]>> {
  const symbolsWithSuffix = symbols.map(s => getAStockSuffix(s))
  const result = await this.client.getKlinesBatch(symbolsWithSuffix, interval, {
    count: options?.count,
    startTime: options?.from,
    endTime: options?.to,
    adjust: options?.adjust,
  })

  const output: Record<string, ARawRow[]> = {}
  for (const [symWithSuffix, compact] of Object.entries(result)) {
    // A 股不同交易所的代码段不重叠，去掉后缀后符号唯一
    const bareSymbol = symWithSuffix.split('.')[0]
    output[bareSymbol] = compactKlineToRows(compact, interval)
  }
  return output
}
```

---

### 4.3 SyncSource 接口可选扩展

```typescript
// src/data-storage/sync-engine/src/source/base.ts — 新增可选方法

export interface SyncSource {
  readonly exchange: string
  readonly kind: 'crypto' | 'a-stock'

  connect(config: Record<string, unknown>): Promise<void>
  fetchSymbols(): Promise<string[]>
  fetchKlines(
    symbol: string,
    interval: string,
    from: number,
    to: number,
  ): Promise<RawKlineRow[]>

  /**
   * 可选：批量拉取多个标的的 K 线数据。
   *
   * 不支持批量查询的 source 不实现此方法。
   * SyncManager 通过 `'fetchKlinesBatch' in source` 进行 feature detection。
   *
   * @param symbols - 标的 ID 列表
   * @param interval - K 线周期
   * @param options - 可选查询参数
   * @returns 每个标的的 K 线行记录数组映射
   */
  fetchKlinesBatch?(
    symbols: string[],
    interval: string,
    options?: { from?: number; to?: number; count?: number; adjust?: string },
  ): Promise<Record<string, RawKlineRow[]>>
}
```

---

### 4.4 SyncState 持久化增强

`SyncStateManager.save()` 已为 `public`，无需变更接口。需要在 `SyncManager` 中调整调用时机。

#### 4.4.1 syncSymbol — 每页完成后立即保存

```typescript
// sync-manager.ts syncSymbol() — 在现有实现基础上增加 per-page save

private async syncSymbol(
  source: SyncSource,
  exchange: string,
  symbol: string,
  interval: string,
  report: SyncReport,
  full?: boolean,
): Promise<void> {
  try {
    if (full) this.state.resetSession(exchange, symbol, interval)
    const lastTs = this.state.getLastTimestamp(exchange, symbol, interval)
    let from = lastTs > 0 ? lastTs + 1 : 0
    let to = Date.now()
    if (from >= to) return

    let totalFetched = 0
    let latestTs = 0

    while (from < to) {
      const rawRows = await source.fetchKlines(symbol, interval, from, to)
      if (rawRows.length === 0) break

      // ... 现有写入 DB 逻辑不变 ...

      // ✨ 每页完成后立即保存 state
      const oldestInBatch = Math.min(...rawRows.map(r => r.timestampStart))
      const newestInBatch = Math.max(...rawRows.map(r => r.timestampStart))
      totalFetched += rawRows.length
      latestTs = Math.max(latestTs, newestInBatch)

      // 增量更新进度（不累计 totalRows 到最终报告，等循环结束）
      this.state.updateSession(exchange, symbol, interval, newestInBatch, rawRows.length)
      this.state.save()  // ← 新增：立即落盘
      to = oldestInBatch
    }

    if (totalFetched > 0) {
      report.totalRowsInserted += totalFetched
    }
  } catch (err) {
    report.errors.push({ symbol, interval, error: String(err) })
  }
}
```

> **并发写入说明**：当前 `syncExchange` 通过 `Promise.all` 并发执行多个标的的同步。若多个 `syncSymbol` 同时调用 `state.save()`，由于 `writeFileSync` 是全量覆写，存在最后写入覆盖前面写入的风险。**短期方案**：在并发批量中，仅在 `Promise.all` 完成后统一 `state.save()`（即当前行为）；单个标的的 `syncSymbol` 直接调用时启用 per-page save。**长期方案**（Phase 4+）：考虑引入写入锁或使用追加式状态文件格式。

---

### 4.5 SyncManager 增强

#### 4.5.1 批量回填模式 syncExchangeBatch

```typescript
// sync-manager.ts — 新增批量回填方法

/**
 * 批量回填单个交易所的全部标的。
 *
 * 要求 SyncSource 实现可选的 fetchKlinesBatch 方法。
 * 不支持的 source 自动降级到 per-symbol 增量同步。
 *
 * @param exName - 交易所标识
 * @param exCfg - 交易所配置
 * @param full - 是否全量回填
 * @returns 同步报告
 */
private async syncExchangeBatch(
  exName: string,
  exCfg: ExchangeConfig,
  full?: boolean,
): Promise<SyncReport> {
  const startTime = Date.now()
  const report: SyncReport = {
    exchange: exName,
    symbolCount: 0,
    totalRowsInserted: 0,
    totalDurationMs: 0,
    errors: [],
  }

  const factory = SyncManager.factories.get(exName)
  if (!factory) {
    report.errors.push({ symbol: '*', interval: '*', error: `未注册 source: ${exName}` })
    report.totalDurationMs = Date.now() - startTime
    return report
  }

  const source = factory({})
  await source.connect({})

  // Feature detection：仅当 source 支持批量查询时走批量模式
  if (typeof (source as any).fetchKlinesBatch !== 'function') {
    return this.syncExchange(exName, exCfg, undefined, undefined, full)
  }

  try {
    let symbols = await source.fetchSymbols()
    report.symbolCount = symbols.length

    const batchSize = exCfg.backfill?.batchSize || 50
    const intervals = exCfg.intervals

    // 全量回填时重置所有标的的会话状态
    if (full) {
      for (const symbol of symbols) {
        for (const inv of intervals) {
          this.state.resetSession(exName, symbol, inv)
        }
      }
    }

    // 每个 batch 所需的 count：日线 10000=~40 年；更短周期需按实际调整
    const countPerBatch = exCfg.backfill?.countPerBatch ?? this.defaultCountForIntervals(intervals)

    for (let i = 0; i < symbols.length; i += batchSize) {
      const batch = symbols.slice(i, i + batchSize)
      console.log(
        `[${exName}] 批次 ${Math.floor(i / batchSize) + 1}/${Math.ceil(symbols.length / batchSize)}`
        + ` | 标的 ${i + 1}-${Math.min(i + batchSize, symbols.length)}/${symbols.length}`
        + ` | 已插 ${report.totalRowsInserted} 行`,
      )

      for (const inv of intervals) {
        try {
          const result = await ((source as any).fetchKlinesBatch as (
            symbols: string[], interval: string, options?: Record<string, unknown>
          ) => Promise<Record<string, any[]>>)(batch, inv, {
            count: countPerBatch,
            adjust: exCfg.backfill?.adjust,
          })

          for (const symbol of batch) {
            const rows = result[symbol]
            if (!rows || rows.length === 0) continue

            const aRows = this.mapToDbRows(source.kind, exName, symbol, inv, rows)
            await this.insertRows(source.kind, aRows)

            const latestTs = Math.max(...rows.map((r: any) => r.timestampStart))
            this.state.updateSession(exName, symbol, inv, latestTs, rows.length)
            report.totalRowsInserted += rows.length
          }

          this.state.save() // 每组 interval 写入后立即保存
        } catch (err) {
          report.errors.push({ symbol: batch.join(','), interval: inv, error: String(err) })
        }
      }
    }
  } catch (err) {
    report.errors.push({ symbol: '*', interval: '*', error: String(err) })
  }

  report.totalDurationMs = Date.now() - startTime
  return report
}

/** 根据周期列表确定合适的每批查询数量 */
private defaultCountForIntervals(intervals: string[]): number {
  // 如果所有周期都是日线或更长，10000 足够
  if (intervals.every(i => i === '1d' || i === '1w' || i === '1M')) return 10000
  // 如果有分钟级周期，需要更大数量（10000 根 1m K 线 ≈ 7 天）
  return 50000
}
```

#### 4.5.2 模式选择逻辑

```typescript
// SyncManager.run() — 自动选择批量/单标的模式

async run(
  exchange?: string,
  interval?: string,
  symbols?: string[],
  full?: boolean,
): Promise<SyncReport[]> {
  const reports: SyncReport[] = []
  const entries = Object.entries(this.config.exchanges)
    .filter(([key]) => !exchange || key === exchange)
    .filter(([, val]) => val.enabled)

  for (const [exName, exCfg] of entries) {
    let report: SyncReport

    // 全量回填 + source 支持 batch + 配置了 batchSize → 走批量模式
    if (full && exCfg.backfill?.batchSize && exCfg.backfill.batchSize > 0) {
      report = await this.syncExchangeBatch(exName, exCfg, full)
    } else {
      report = await this.syncExchange(exName, exCfg, interval, symbols, full)
    }
    reports.push(report)
  }
  return reports
}
```

---

### 4.6 配置扩展

```json
{
  "exchanges": {
    "TICKFLOW": {
      "enabled": true,
      "intervals": ["1d"],
      "symbols": "all",
      "backfill": {
        "batchSize": 50,
        "countPerBatch": 10000,
        "adjust": "forward",
        "maxConcurrent": 5
      },
      "request": {
        "maxRetries": 5,
        "baseDelayMs": 1000,
        "maxDelayMs": 30000,
        "rateLimitPerMin": 50
      },
      "autoSync": {
        "enabled": true,
        "marketType": "a-stock",
        "timezone": "Asia/Shanghai",
        "closeHour": 15,
        "closeMinute": 0
      }
    },
    "OKX": {
      "enabled": true,
      "intervals": ["3m", "15m", "1h", "4h", "1d"],
      "symbols": "all",
      "backfill": {
        "maxConcurrent": 3
      },
      "request": {
        "maxRetries": 3,
        "rateLimitPerMin": 60
      },
      "autoSync": {
        "enabled": true,
        "marketType": "crypto",
        "timezone": "UTC",
        "minIntervalMs": {
          "3m": 900000,
          "15m": 900000,
          "1h": 900000,
          "4h": 900000,
          "1d": 900000
        }
      }
    }
  }
}
```

**新增/变更字段说明**：

| 字段 | 默认值 | 适用源 | 说明 |
|------|--------|--------|------|
| `request.maxRetries` | 3 | 所有 | 单个请求的最大重试次数。0=不重试 |
| `request.baseDelayMs` | 1000 | 所有 | 指数退避初始延迟 ms |
| `request.maxDelayMs` | 30000 | 所有 | 指数退避最大延迟 ms |
| `request.rateLimitPerMin` | 不限 | 所有 | 每分钟最大请求数。不配置则不限制 |
| `backfill.batchSize` | 无 | 支持批量 | 每批查询的标的数。>0 且 source 支持时启用批量模式 |
| `backfill.countPerBatch` | 自动计算 | 支持批量 | 每批查询返回的 K 线根数。不配置则根据周期自动推算 |
| `backfill.adjust` | 无 | A 股 | 复权类型（`none`/`forward`/`backward`）。仅 TickFlow 有效 |
| `autoSync.timezone` | UTC | 所有 | 自动同步的时区。A 股用 `Asia/Shanghai` |

> **配置传递链路**：`sync.config.json` → `SyncManager` 构造时解析 → `factory({})` 时传入 `request` 和 `backfill` 子配置 → 各 Adapter 构造函数转发给 Client。

---

### 4.7 错误处理

```
请求层（各 Client + withRetry）:
  HttpError(429)    → 读 Retry-After 头退避，否则指数退避 + 抖动
  HttpError(5xx)    → 指数退避 + 抖动
  网络/超时错误      → 指数退避 + 抖动
  HttpError(4xx)    → 不重试，立即抛出
  重试耗尽           → 抛出最后一次 Error

同步层（SyncManager）:
  batch 模式:        单组 API 调用失败 → 记录 error，继续下一组
  batch 模式:        单标的映射/写入失败 → try/catch，记录 error，继续下一标的
  per-symbol 模式:   单标的失败 → 记录 error，继续下一标的
  单个标的/组失败不影响其他标的

DB 层:
  INSERT OR IGNORE   → 保证幂等写入
  每组写入后          → 立即 state.save()
```

---

### 4.8 边界情况

| 场景 | 行为 |
|------|------|
| **空数据集** | API 返回空数组 → 跳过，不写 DB，不改变 state。`CompactKlineData` 为 `{timestamp: [], ...}` 时 `rawRows.length === 0` 触发提前退出 |
| **新上市股票** | `fetchSymbols` 返回 → `lastTimestamp=0` → batch 模式自动覆盖全部历史 |
| **退市股票** | batch 模式正常查到退市日数据并写入（最后交易日之后无新数据） |
| **中途 `Ctrl+C`** | 已写入的 K 线因 `INSERT OR IGNORE` 不会重复，per-page `state.save()` 记录了精确的断点位置，重跑自动跳过已完成部分 |
| **网络断开再恢复** | 重试耗尽后标记 error，不影响其他标的。下次重跑 `getLastTimestamp` 跳过已完成部分 |
| **同一标的多次运行** | DB unique key 保证不重复（A 股: `instrument_id + interval + date_closed + adjust_flag`；Crypto: `exchange + symbol + interval + timestamp_start`） |
| **API 新增字段** | `CompactKlineData` 多出的字段被 mapper 忽略。（注：若新增字段非可选，需同步更新类型；这只影响类型编译，不影响运行时） |
| **`from=0` 初次同步** | 适用于日线（~6000 根 / 标的）。分钟级数据（数百万根）需配合 `count` 分页收敛。当前 TickFlow 限定 `intervals: ["1d"]`，不受影响 |
| **state.save() 并发** | 见 §4.4.1 并发写入说明。短期规避方案为仅在 `Promise.all` 完成后保存 |
| **批量模式空响应** | `result[symbol]` 不存在或为空 → `continue`，静默跳过。建议未来增加 debug 级别日志 |
| **跨交易所符号冲突** | A 股场景下 SZ/SH/BJ 代码段互斥，不会冲突。Crypto 场景下 `OkxAdapter` 不使用批量模式，不存在此问题 |

---

## 5. 实施计划（分阶段）

### 阶段总览

```
Phase 1 ──► 共享基础设施（retry + rate-limit + HttpError）
  │
  ├── Phase 2 ──► TickFlow 接入 + A 股专项修复（后缀 + amount）
  │
  ├── Phase 3 ──► TickFlow 批量模式 + SyncManager 检查点增强
  │
  ├── Phase 4 ──► OKX 接入弹性层（retry + rate-limit）
  │
  └── Phase 5 ──►（未来）OKX 批量模式 / 新数据源接入
```

### Phase 1：共享基础设施（无数据源变更）

| # | 任务 | 涉及文件 | 说明 |
|---|------|---------|------|
| 1.1 | HttpError 类 | `src/.../sync-engine/src/http/http-error.ts`（新增） | 携带 status + headers 的错误类型 |
| 1.2 | withRetry 函数 | `src/.../sync-engine/src/http/retry.ts`（新增） | 指数退避 + 抖动 + 429 Retry-After |
| 1.3 | TokenBucket 类 | `src/.../sync-engine/src/http/rate-limit.ts`（新增） | 可配置限速器 |
| 1.4 | 单元测试 | `src/.../sync-engine/src/http/__tests__/`（新增） | retry 多种状态码、bucket 并发消费、退避算法精度 |

### Phase 2：TickFlow 接入弹性层 + A 股修复

| # | 任务 | 涉及文件 | 说明 |
|---|------|---------|------|
| 2.1 | StockCodeUtils | `src/.../sources/tickflow/stock-code-utils.ts`（新增） | `getAStockSuffix()` 前缀式正则 |
| 2.2 | TickFlowClient 接入 withRetry | `client.ts` | `request()` 包装 + 抛出 HttpError |
| 2.3 | TickFlowClient 接入 TokenBucket | `client.ts` | 构造时按配置初始化限速器 |
| 2.4 | TickFlowAdapter 后缀修复 | `tickflow-adapter.ts` | `fetchKlines` 调用 `getAStockSuffix` |
| 2.5 | mappers amount 修复 | `mappers.ts` | `amount` 从 `data.amount[i]` 取值 |
| 2.6 | 类型扩展 | `types.ts` | `TickFlowClientConfig` 增加 `maxRetries`、`rateLimitPerMin`、`baseDelayMs`、`maxDelayMs` |
| 2.7 | 适配器测试 | `tickflow-adapter.test.ts` | mock client 验证重试/限速/后缀路由/amount |

### Phase 3：TickFlow 批量模式 + 检查点增强

| # | 任务 | 涉及文件 | 说明 |
|---|------|---------|------|
| 3.1 | SyncSource 接口扩展 | `src/.../source/base.ts` | 新增可选方法 `fetchKlinesBatch?()` |
| 3.2 | TickFlowClient 批量方法 | `client.ts` | `getKlinesBatch()` |
| 3.3 | TickFlowAdapter 批量方法 | `tickflow-adapter.ts` | `fetchKlinesBatch()` 实现 + 后缀映射 |
| 3.4 | KlinesBatchResult 类型 | `types.ts` | 批量响应类型 |
| 3.5 | SyncManager.syncExchangeBatch | `sync-manager.ts` | 批量回填模式 + resetSession on full |
| 3.6 | SyncManager.run 模式选择 | `sync-manager.ts` | full + batchSize → batch；否则 per-symbol |
| 3.7 | syncSymbol 检查点 | `sync-manager.ts` | 每页写入后立即 `state.save()` |
| 3.8 | 配置验证 | `sync.config.json` | 新增 `request` 字段 + TICKFLOW 的 `marketType` 修正为 `a-stock` |
| 3.9 | 集成测试 | `sync-manager.test.ts` | batch 回填、检查点恢复、模式降级 |

### Phase 4：OKX 接入弹性层

| # | 任务 | 涉及文件 | 说明 |
|---|------|---------|------|
| 4.1 | OkxClient 接入 withRetry | `src/.../sources/okx/client.ts` | `request()` 和 `requestWithProxy()` 包装 |
| 4.2 | OkxClient 接入 TokenBucket | `src/.../sources/okx/client.ts` | OKX 公开接口 20次/2s 限速 |
| 4.3 | OKX 类型扩展 | `types.ts` | `OkxClientConfig` 增加 `maxRetries`、`rateLimitPerMin` |
| 4.4 | 配置 | `sync.config.json` | OKX 的 `request` 配置段 |

### Phase 5：未来扩展

| # | 任务 | 涉及文件 | 说明 |
|---|------|---------|------|
| 5.1 | 新数据源接入 | 新 adapter | 新 source 只需实现 `SyncSource`，自动获得弹性能力 |
| 5.2 | state.save() 并发安全 | `sync-state.ts` | 引入写入锁或追加式格式（如需要） |
| 5.3 | OKX 批量模式 | `okx-adapter.ts` | 如 OKX 日后支持批量查询接口 |

---

### 测试策略

| 测试文件 | Phase | 操作 |
|---------|-------|------|
| `http/__tests__/retry.test.ts`（新增） | 1 | 验证 withRetry 退避算法、不可重试错误、429 Retry-After、重试耗尽 |
| `http/__tests__/rate-limit.test.ts`（新增） | 1 | 验证 TokenBucket 消费、等待、睡眠后补令牌、并发消费 |
| `http/__tests__/http-error.test.ts`（新增） | 1 | 验证 HttpError 携带 status/headers |
| `tickflow-adapter.test.ts` | 2 | 增强：mock client 验证重试/限速/后缀路由/amount 修复 |
| `stock-code-utils.test.ts`（新增） | 2 | 验证各种 A 股代码段的后缀识别（SH/SZ/BJ 及边界情况） |
| `client.test.ts`（新增） | 2-3 | 验证 HttpError 抛出、withRetry 集成、TokenBucket 集成 |
| `sync-manager.test.ts` | 3 | 增强：验证 batch 回填模式、检查点持久化、模式降级、resetSession on full |
| `sync-state.test.ts` | 3 | 无变化（save() 接口稳定） |

---

## 6. 附：关键估算

### A 股（TickFlow · 5000 只 · 日线 · 每只 ~5000 根）

| 模式 | 请求次数 | 60/min 限速下耗时 | 中断后恢复 |
|------|---------|-----------------|-----------|
| **当前 per-symbol** | 5000 | ~83 分钟 | 从头开始 |
| **batch 50/req** | 100 | ~2 分钟 | 每组粒度（50只）继续 |
| **batch 100/req** | 50 | ~1 分钟 | 每组粒度（100只）继续 |

批量接口 + 检查点组合后，全量同步从 83 分钟降至 2 分钟，且任意中断恢复损失不超过 50 只标的。

### 加密货币（OKX · ~200 合约 · 全周期）

| 模式 | 请求次数（5 周期） | 60/min 限速下耗时 | 中断后恢复 |
|------|-------------------|-----------------|-----------|
| **当前 per-symbol** | 1000 | ~17 分钟 | 从头开始 |
| **接入 elastic 后** | 1000（更稳定） | ~17 分钟 | per-symbol 粒度继续 |

OKX 主要收益不在请求次数减少，而在网络抖动/限流场景下的自动恢复能力。如日后 OKX 支持批量查询接口，可进一步优化。

---

## 7. 与相关规范的关系

| 规范 | 关系 |
|------|------|
| `data-pipeline-restructure.md` | 本方案在 pipeline 重构后的 SyncSource 架构上建设，不改变数据流方向 |
| `architecture-overview.md` | 同步引擎是 data-storage 层的核心组件，弹性增强是本组件的质量属性提升 |
