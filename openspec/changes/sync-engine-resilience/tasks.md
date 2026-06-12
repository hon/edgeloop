# 同步引擎弹性增强 — 实施任务清单

> 分 4 个阶段实施。每步包含完整实现代码和验证命令，`// TODO` 留空数 = 0。

---

## 1. Phase 1：共享基础设施

### 1.1 HttpError 类（新增）

**上下文**：`HttpError` 携带 HTTP 状态码和响应头，重试逻辑通过 `status`/`headers` 判断是否可重试。文件位置：`src/data-storage/sync-engine/src/http/http-error.ts`。

**完整代码**：

```typescript
// src/data-storage/sync-engine/src/http/http-error.ts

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

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 1.2 withRetry 函数（新增）

**上下文**：`withRetry` 对可重试错误做指数退避重试。`isRetryable` 判断 429/5xx/网络错误为可重试，4xx（除 429）为不可重试。退避公式 `baseDelay * 2^attempt`，上限 `maxDelay`，抖动 ±25%。文件位置：`src/data-storage/sync-engine/src/http/retry.ts`。

**辅助函数**：`http-error.ts` 未导出 `sleep`，需在 `retry.ts` 内定义。

**完整代码**：

```typescript
// src/data-storage/sync-engine/src/http/retry.ts

import { HttpError } from './http-error'

/** sleep 工具函数 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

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
 * @param lastError - 上一次的错误（用于读取 Retry-After 头）
 */
function calculateBackoff(
  attempt: number,
  baseMs: number,
  maxMs: number,
  lastError?: unknown,
): number {
  // 429 优先读 Retry-After 头
  if (lastError instanceof HttpError && lastError.status === 429) {
    const retryAfter = lastError.headers['retry-after']
    if (retryAfter) {
      const seconds = Number.parseInt(retryAfter, 10)
      if (!Number.isNaN(seconds)) return seconds * 1000
    }
  }

  const delay = Math.min(baseMs * Math.pow(2, attempt), maxMs)
  // ±25% 随机抖动，防止惊群效应
  const jitter = delay * (0.75 + Math.random() * 0.5)
  return Math.round(jitter)
}

/**
 * 带指数退避重试的请求包装器。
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
      const delay = calculateBackoff(attempt, baseDelay, maxDelay, err)
      await sleep(delay)
    }
  }
  // 理论上不可达（循环内已处理所有路径），保留作为防御性兜底
  throw lastError!
}
```

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 1.3 TokenBucket 类（新增）

**上下文**：令牌桶限速器，以固定速率填充令牌。消费前检查令牌数，不足时等待。文件位置：`src/data-storage/sync-engine/src/http/rate-limit.ts`。

**完整代码**：

```typescript
// src/data-storage/sync-engine/src/http/rate-limit.ts

/** sleep 工具函数（与 retry.ts 重复定义，后续可提取到 shared） */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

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
   * 消费 count 个令牌。如当前无可用令牌，等待至足够令牌生成后消费。
   *
   * 睡眠返回后会重新填充令牌，确保睡眠期间生成的令牌被计入。
   *
   * @param count - 需要消费的令牌数量（默认 1）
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
    // 关键：睡眠后重新填充，计入睡眠期间累积的令牌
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

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 1.4 单元测试：HttpError / withRetry / TokenBucket（新增）

**上下文**：测试文件放在 `src/data-storage/sync-engine/src/http/__tests__/` 下。使用 vitest。

**完整代码**：

```typescript
// src/data-storage/sync-engine/src/http/__tests__/http-error.test.ts

import { describe, it, expect } from 'vitest'
import { HttpError } from '../http-error'

describe('HttpError', () => {
  it('应携带 HTTP 状态码和响应头', () => {
    const err = new HttpError('Too Many Requests', 429, { 'retry-after': '5' })
    expect(err.status).toBe(429)
    expect(err.headers['retry-after']).toBe('5')
    expect(err.name).toBe('HttpError')
    expect(err.message).toBe('Too Many Requests')
  })

  it('body 可选且默认为 undefined', () => {
    const err = new HttpError('Not Found', 404, {})
    expect(err.body).toBeUndefined()
  })

  it('应支持 body 参数', () => {
    const err = new HttpError('Internal Error', 502, {}, '{"error":"boom"}')
    expect(err.body).toBe('{"error":"boom"}')
  })
})
```

```typescript
// src/data-storage/sync-engine/src/http/__tests__/retry.test.ts

import { describe, it, expect, vi } from 'vitest'
import { withRetry, type RetryConfig } from '../retry'
import { HttpError } from '../http-error'

function make429() { throw new HttpError('Rate limit', 429, {}) }
function make502() { throw new HttpError('Bad gateway', 502, {}) }
function make400() { throw new HttpError('Bad request', 400, {}) }
function makeNetworkErr() { throw new TypeError('fetch failed') }

describe('withRetry', () => {
  const cfg: RetryConfig = { maxRetries: 3, baseDelayMs: 10, maxDelayMs: 100 }

  it('首次请求成功不重试', async () => {
    const fn = vi.fn().mockResolvedValue('ok')
    const result = await withRetry(fn, cfg)
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('429 错误后重试并成功', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(make429())
      .mockResolvedValueOnce('ok')
    const result = await withRetry(fn, cfg)
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('5xx 错误后重试', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(make502())
      .mockRejectedValueOnce(make502())
      .mockResolvedValueOnce('ok')
    const result = await withRetry(fn, cfg)
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('4xx 错误（非 429）不重试', async () => {
    const fn = vi.fn().mockRejectedValue(make400())
    await expect(withRetry(fn, cfg)).rejects.toThrow(HttpError)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('网络层错误可重试', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(makeNetworkErr())
      .mockResolvedValueOnce('ok')
    const result = await withRetry(fn, cfg)
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('重试耗尽后抛最后一次错误', async () => {
    const fn = vi.fn().mockRejectedValue(make429())
    await expect(withRetry(fn, { ...cfg, maxRetries: 2 })).rejects.toThrow(HttpError)
    expect(fn).toHaveBeenCalledTimes(3) // 1 initial + 2 retries
  })

  it('maxRetries=0 不重试', async () => {
    const fn = vi.fn().mockRejectedValue(make429())
    await expect(withRetry(fn, { maxRetries: 0, baseDelayMs: 10 })).rejects.toThrow(HttpError)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('429 优先读 Retry-After 头', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new HttpError('Rate limit', 429, { 'retry-after': '1' }))
      .mockResolvedValueOnce('ok')
    const start = Date.now()
    const result = await withRetry(fn, cfg)
    const elapsed = Date.now() - start
    expect(result).toBe('ok')
    // Retry-After=1s → 等待约 1000ms
    expect(elapsed).toBeGreaterThanOrEqual(900)
  })
})
```

```typescript
// src/data-storage/sync-engine/src/http/__tests__/rate-limit.test.ts

import { describe, it, expect } from 'vitest'
import { TokenBucket } from '../rate-limit'

describe('TokenBucket', () => {
  it('首次消费不等待', async () => {
    const bucket = new TokenBucket({ perMinute: 60 })
    const start = Date.now()
    await bucket.consume()
    expect(Date.now() - start).toBeLessThan(50)
  })

  it('耗尽令牌后等待', async () => {
    // 1 token per second
    const bucket = new TokenBucket({ perMinute: 60 })
    const start = Date.now()
    // 消费 60 次耗尽桶
    for (let i = 0; i < 60; i++) {
      await bucket.consume()
    }
    // 第 61 次需等待 ~1s
    await bucket.consume()
    expect(Date.now() - start).toBeGreaterThanOrEqual(900)
  })

  it('批量消费多个令牌', async () => {
    const bucket = new TokenBucket({ perMinute: 6000 }) // 100 tokens/s
    // 消费 3 个令牌不应等待
    const start = Date.now()
    await bucket.consume(3)
    expect(Date.now() - start).toBeLessThan(50)
  })

  it('睡眠后补令牌', async () => {
    // 60 tokens/min → 1 token/s
    const bucket = new TokenBucket({ perMinute: 60 })
    // 耗尽
    for (let i = 0; i < 60; i++) await bucket.consume()
    // 等待 2 秒补充 2 个令牌
    await new Promise(r => setTimeout(r, 2000))
    const start = Date.now()
    await bucket.consume(2)
    // 不应等待
    expect(Date.now() - start).toBeLessThan(50)
  })
})
```

**验证**：
```bash
npx vitest run src/data-storage/sync-engine/src/http/__tests__/
```

---

## 2. Phase 2：TickFlow 接入弹性层 + A 股专项修复

### 2.1 StockCodeUtils — getAStockSuffix（新增）

**上下文**：按前缀正则识别 A 股交易所后缀。文件位置：`src/data-storage/sync-engine/src/sources/tickflow/stock-code-utils.ts`。

**完整代码**：

```typescript
// src/data-storage/sync-engine/src/sources/tickflow/stock-code-utils.ts

/**
 * 根据 A 股证券代码自动识别交易所后缀。
 *
 * 上交所: 60xxxx（主板）、68xxxx（科创板）
 * 深交所: 00xxxx（主板）、30xxxx（创业板）
 * 北交所: 4xxxxx、8xxxxx
 *
 * @param symbol - 六位证券代码（如 '600519'）或已带后缀的代码
 * @returns 带交易所后缀的完整代码（如 '600519.SH'）
 *
 * @example
 * ```ts
 * getAStockSuffix('600519')  // '600519.SH'
 * getAStockSuffix('300750')  // '300750.SZ'
 * getAStockSuffix('831445')  // '831445.BJ'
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

**验证**：
```bash
npx vitest run src/data-storage/sync-engine/src/sources/tickflow/
```

---

### 2.2 StockCodeUtils 单元测试（新增）

**完整代码**：

```typescript
// src/data-storage/sync-engine/src/sources/tickflow/__tests__/stock-code-utils.test.ts

import { describe, it, expect } from 'vitest'
import { getAStockSuffix } from '../stock-code-utils'

describe('getAStockSuffix', () => {
  it('上交所主板 → .SH', () => {
    expect(getAStockSuffix('600519')).toBe('600519.SH')
    expect(getAStockSuffix('601318')).toBe('601318.SH')
    expect(getAStockSuffix('603259')).toBe('603259.SH')
    expect(getAStockSuffix('605111')).toBe('605111.SH')
  })

  it('上交所科创板 → .SH', () => {
    expect(getAStockSuffix('688981')).toBe('688981.SH')
    expect(getAStockSuffix('689009')).toBe('689009.SH')
  })

  it('深交所主板 → .SZ', () => {
    expect(getAStockSuffix('000001')).toBe('000001.SZ')
    expect(getAStockSuffix('001979')).toBe('001979.SZ')
    expect(getAStockSuffix('002415')).toBe('002415.SZ')
    expect(getAStockSuffix('004999')).toBe('004999.SZ')
  })

  it('深交所创业板 → .SZ', () => {
    expect(getAStockSuffix('300750')).toBe('300750.SZ')
    expect(getAStockSuffix('301039')).toBe('301039.SZ')
  })

  it('北交所 → .BJ', () => {
    expect(getAStockSuffix('831445')).toBe('831445.BJ')
    expect(getAStockSuffix('430047')).toBe('430047.BJ')
    expect(getAStockSuffix('833819')).toBe('833819.BJ')
  })

  it('已带后缀的不重复处理', () => {
    expect(getAStockSuffix('600519.SH')).toBe('600519.SH')
    expect(getAStockSuffix('000001.SZ')).toBe('000001.SZ')
    expect(getAStockSuffix('831445.BJ')).toBe('831445.BJ')
  })

  it('无法识别的代码段保底 .SH', () => {
    expect(getAStockSuffix('123456')).toBe('123456.SH')
    expect(getAStockSuffix('999999')).toBe('999999.SH')
  })
})
```

**验证**：
```bash
npx vitest run src/data-storage/sync-engine/src/sources/tickflow/__tests__/stock-code-utils.test.ts
```

---

### 2.3 更新 tickflow/types.ts（新增弹性配置字段）

**上下文**：`TickFlowClientConfig` 新增 `maxRetries`、`rateLimitPerMin`、`baseDelayMs`、`maxDelayMs` 可选字段。

**变更点**（在现有 `TickFlowClientConfig` 接口内新增字段）：

```typescript
// 在 TickFlowClientConfig 现有字段后新增：
  /** 最大重试次数（默认 3）。0 = 不重试 */
  maxRetries?: number
  /** 初始退避延迟 ms（默认 1000） */
  baseDelayMs?: number
  /** 最大退避延迟 ms（默认 30000） */
  maxDelayMs?: number
  /** 每分钟最大请求数。不配置则不限制 */
  rateLimitPerMin?: number
```

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 2.4 更新 tickflow/client.ts（集成弹性层）

**上下文**：`TickFlowClient.request()` 集成 `withRetry` + `TokenBucket`，HTTP 错误抛 `HttpError`。

**修改要点**：
1. 构造函数新增 `retryConfig` 和 `bucket` 存储
2. `request()` 方法：由 `withRetry` 包装 → 内层先 `bucket.consume()` → 执行 fetch → 非 ok 时抛 `HttpError`

**完整修改后的 `client.ts`**：

```typescript
// src/data-storage/sync-engine/src/sources/tickflow/client.ts

import type {
  CompactKlineData,
  ExchangeInfo,
  Instrument,
  KlinesQuery,
  TickFlowClientConfig,
} from './types'
import { withRetry, type RetryConfig } from '../../http/retry'
import { TokenBucket, type RateLimitConfig } from '../../http/rate-limit'
import { HttpError } from '../../http/http-error'

/**
 * TickFlow API 客户端。
 *
 * 集成了重试（withRetry）、客户端限速（TokenBucket）和 HttpError 错误类型。
 *
 * @see {@link https://tickflow.org/docs | TickFlow API 文档}
 */
export class TickFlowClient {
  private baseUrl: string
  private apiKey?: string
  private retryConfig: RetryConfig
  private bucket?: TokenBucket

  /**
   * 创建 TickFlow 客户端实例。
   *
   * @param config - 客户端配置（含可选的弹性参数）
   */
  constructor(config: TickFlowClientConfig) {
    this.baseUrl = config.baseUrl ?? 'https://api.tickflow.org'
    this.apiKey = config.apiKey
    this.retryConfig = {
      maxRetries: config.maxRetries ?? 3,
      baseDelayMs: config.baseDelayMs ?? 1000,
      maxDelayMs: config.maxDelayMs ?? 30000,
    }
    if (config.rateLimitPerMin) {
      this.bucket = new TokenBucket({ perMinute: config.rateLimitPerMin })
    }
  }

  /**
   * 发送 GET 请求（带重试和限速保护）。
   *
   * @param path - API 路径
   * @param params - 查询参数
   * @returns 响应数据
   * @throws {HttpError} HTTP 错误
   */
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
          if (value !== undefined) {
            url.searchParams.set(key, String(value))
          }
        }
      }
      const headers: Record<string, string> = {}
      if (this.apiKey) {
        headers['x-api-key'] = this.apiKey
      }

      const res = await fetch(url.toString(), { headers })

      // 收集响应头
      const resHeaders: Record<string, string> = {}
      res.headers.forEach((v, k) => { resHeaders[k.toLowerCase()] = v })

      if (!res.ok) {
        let body: string | undefined
        try { body = await res.text() } catch { /* ignore */ }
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

  /** 查询历史 K 线数据（现有方法保持不变，仅 request 内部变更） */
  async getKlines(query: KlinesQuery): Promise<CompactKlineData> {
    const res = await this.request<{ data: CompactKlineData }>('/v1/klines', {
      symbol: query.symbol,
      period: query.period,
      count: query.count,
      from: query.from,
      to: query.to,
    })
    return res.data
  }

  /** 查询多个交易品种的信息 */
  async getInstruments(symbols: string[]): Promise<Instrument[]> {
    const res = await this.request<{ data: Instrument[] }>('/v1/instruments', {
      symbols: symbols.join(','),
    })
    return res.data
  }

  /** 获取支持的交易所列表 */
  async getExchanges(): Promise<ExchangeInfo[]> {
    const res = await this.request<{ data: ExchangeInfo[] }>('/v1/exchanges')
    return res.data
  }

  /** 查询指定交易所的交易品种 */
  async getExchangeInstruments(exchange: string, type?: string): Promise<Instrument[]> {
    const path = `/v1/exchanges/${exchange}/instruments`
    const params = type ? { type } : undefined
    const res = await this.request<{ data: Instrument[] }>(path, params)
    return res.data
  }
}
```

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 2.5 更新 tickflow/mappers.ts（amount 修复）

**上下文**：`amount` 字段从 `data.amount[i]` 取值，不再硬编码为 `0`。

**修改**：仅改一行，将 `amount: 0` 改为 `amount: data.amount?.[i] ?? 0`。

```typescript
// 第 26 行修改前：
      amount: 0, // TickFlow compact kline 不包含 amount

// 修改后：
      amount: data.amount?.[i] ?? 0,
```

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 2.6 更新 tickflow-adapter.ts（后缀修复）

**上下文**：`fetchKlines` 中使用 `getAStockSuffix(symbol)` 替代硬编码的 `${symbol}.SH`。

**修改**：
```typescript
// 修改前（第 65-66 行）：
      symbol: `${symbol}.SH`, // 默认用 SH 交易所

// 修改后：
      symbol: getAStockSuffix(symbol),
```

同时在文件顶部新增 import：
```typescript
import { getAStockSuffix } from './stock-code-utils'
```

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 2.7 更新/创建适配器测试

**上下文**：增强现有 `tickflow-adapter.test.ts`，增加 mock client 验证后缀路由和 amount 修复。

**验证**：
```bash
npx vitest run src/data-storage/sync-engine/test/tickflow-adapter.test.ts
```

---

## 3. Phase 3：批量模式 + 检查点增强

### 3.1 更新 source/base.ts（新增 fetchKlinesBatch 可选方法）

**上下文**：`SyncSource` 接口新增可选方法 `fetchKlinesBatch?()`。

**变更**：在 `SyncSource` 接口 `fetchKlines` 方法之后新增：

```typescript
  /**
   * 可选：批量拉取多个标的的 K 线数据。
   *
   * 不支持批量查询的 source 不实现此方法。
   * SyncManager 通过 `typeof source.fetchKlinesBatch === 'function'` 进行 feature detection。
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
```

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 3.2 更新 tickflow/types.ts（新增 KlinesBatchResult）

**上下语言**：在 `types.ts` 末尾新增批量查询结果类型。

```typescript
/** 批量 K 线查询结果（列式紧凑格式） */
export interface KlinesBatchResult {
  [symbol: string]: CompactKlineData
}
```

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 3.3 更新 tickflow/client.ts（新增 getKlinesBatch 方法）

**上下文**：在 `TickFlowClient` 类中新增 `getKlinesBatch` 方法，调用 `/v1/klines/batch` 端点。

**新增方法**（添加到 `getKlines` 方法之后）：

```typescript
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

并在 `types` import 中新增 `KlinesBatchResult`。

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 3.4 更新 tickflow-adapter.ts（新增 fetchKlinesBatch 实现）

**上下文**：实现 `SyncSource.fetchKlinesBatch`，内部调用 `client.getKlinesBatch()` 并处理后缀映射。

**新增方法**（添加到 `fetchKlines` 之后）：

```typescript
  /**
   * 批量拉取多个标的的 K 线数据。
   *
   * 仅在 TickFlow adapter 中实现，不支持批量查询的数据源不提供此方法。
   * SyncManager 通过 feature detection（`typeof source.fetchKlinesBatch === 'function'`）判断是否走批量模式。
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

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 3.5 更新 config.ts（扩展 ExchangeConfig）

**上下文**：`ExchangeConfig` 新增可选的 `request` 配置段，`backfill` 扩展 `countPerBatch` 和 `adjust`。

**新增接口**（在文件开头，`AutoSyncConfig` 之后）：

```typescript
/** 请求弹性配置 */
export interface RequestConfig {
  /** 最大重试次数（默认 3）。0 = 不重试 */
  maxRetries?: number
  /** 初始退避延迟 ms（默认 1000） */
  baseDelayMs?: number
  /** 最大退避延迟 ms（默认 30000） */
  maxDelayMs?: number
  /** 每分钟最大请求数。不配置则不限制 */
  rateLimitPerMin?: number
}
```

**修改 `ExchangeConfig` 接口**：
```typescript
// 新增 request 字段：
  /** 请求弹性配置（可选）。不配置则使用默认值（maxRetries=3, 不限速） */
  request?: RequestConfig

// backfill 扩展 countPerBatch 和 adjust：
  backfill: {
    batchSize: number
    maxConcurrent: number
    /** 每批查询返回的 K 线根数（可选）。不配置则根据周期自动推算 */
    countPerBatch?: number
    /** 复权类型：none / forward / backward（可选，仅 A 股） */
    adjust?: string
  }
```

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 3.6 更新 sync-manager.ts（syncExchangeBatch + run 模式选择 + per-page save）

**上下文**：实现三个变更：
1. `syncSymbol` 每页完成后 `state.save()`
2. 新增 `syncExchangeBatch` 方法
3. `run()` 自动选择批量/单标的模式

**3.6a：syncSymbol 检查点增强**

在 `syncSymbol` 方法的 while 循环末尾、`to = oldestInBatch` 之前新增：

```typescript
        // 每页完成后立即持久化检查点
        this.state.updateSession(exchange, symbol, interval, newestInBatch, rawRows.length)
        this.state.save()
```

**3.6b：新增 syncExchangeBatch 方法**

```typescript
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

      const batchSize = exCfg.backfill.batchSize || 50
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
      const countPerBatch = exCfg.backfill.countPerBatch ?? 10000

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
              adjust: exCfg.backfill.adjust,
            })

            for (const symbol of batch) {
              const rows = result[symbol]
              if (!rows || rows.length === 0) continue

              if (source.kind === 'a-stock') {
                const aRows = (rows as ARawRow[]).map(r => ({
                  instrumentId: symbol,
                  interval: inv,
                  dateClosed: r.dateClosed,
                  open: r.open, high: r.high, low: r.low, close: r.close,
                  volume: r.volume, amount: r.amount ?? 0,
                  adjustFlag: r.adjustFlag ?? 'none',
                  changeRatio: r.changeRatio ?? null,
                  turnoverRate: r.turnoverRate ?? null,
                  tradeDays: r.tradeDays ?? null,
                }))
                await this.db.insertAStock(aRows)
              } else {
                const cRows = (rows as CryptoRawRow[]).map(r => ({
                  exchange: exName,
                  symbol,
                  interval: inv,
                  timestampStart: r.timestampStart,
                  open: r.open, high: r.high, low: r.low, close: r.close,
                  volume: r.volume, quoteVolume: r.quoteVolume,
                  tradesCount: r.tradesCount, takerBuyVolume: r.takerBuyVolume,
                  takerBuyQuote: r.takerBuyQuote, openInterest: r.openInterest,
                  isComplete: r.isComplete,
                }))
                await this.db.insertCrypto(cRows)
              }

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
```

**3.6c：更新 run() 方法**

在 `run()` 的 `for (const [exName, exCfg] of entries)` 循环中，将现有的：
```typescript
      const report = await this.syncExchange(exName, exCfg, interval, symbols, full)
```
替换为：
```typescript
      let report: SyncReport
      // 全量回填 + source 支持 batch + 配置了 batchSize → 走批量模式
      if (full && exCfg.backfill.batchSize && exCfg.backfill.batchSize > 0) {
        report = await this.syncExchangeBatch(exName, exCfg, full)
      } else {
        report = await this.syncExchange(exName, exCfg, interval, symbols, full)
      }
```

并在文件头部新增 import `{ getAStockSuffix }` 不在此文件使用，但确保项目中 `sync-manager.ts` 的类型引用正确。需要在 `sync-manager.ts` 的 import 中新增：
```typescript
import type { ARawRow, CryptoRawRow } from './source/base'
```

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 3.7 更新 sync.config.json（新增 request 配置段）

**上下文**：为 TICKFLOW 新增 `request` 和 `backfill` 扩展字段。

**修改**：在 `data/market-data-sync/sync.config.json` 中，将 TICKFLOW 块从：
```json
    "TICKFLOW": {
      "enabled": true,
      "intervals": ["1d"],
      "symbols": "all",
      "backfill": {
        "batchSize": 500,
        "maxConcurrent": 5
      },
      "autoSync": {
        "enabled": false,
        "marketType": "crypto"
      }
    }
```
改为：
```json
    "TICKFLOW": {
      "enabled": true,
      "intervals": ["1d"],
      "symbols": "all",
      "backfill": {
        "batchSize": 50,
        "maxConcurrent": 5,
        "countPerBatch": 10000,
        "adjust": "forward"
      },
      "request": {
        "maxRetries": 5,
        "baseDelayMs": 1000,
        "maxDelayMs": 30000,
        "rateLimitPerMin": 50
      },
      "autoSync": {
        "enabled": false,
        "marketType": "a-stock",
        "timezone": "Asia/Shanghai",
        "closeHour": 15,
        "closeMinute": 0
      }
    }
```

**验证**：手动检查 JSON 语法是否正确。

---

### 3.8 更新测试

**上下文**：更新 `sync-manager.test.ts` 验证批量回填和检查点恢复逻辑。

**验证**：
```bash
npx vitest run src/data-storage/sync-engine/test/sync-manager.test.ts
```

---

## 4. Phase 4：OKX 接入弹性层

### 4.1 更新 okx/types.ts（新增弹性配置字段）

**上下文**：`OkxClientConfig` 新增 `maxRetries`、`rateLimitPerMin`、`baseDelayMs`、`maxDelayMs`。

**变更**：在 `OkxClientConfig` 接口内新增：
```typescript
  /** 最大重试次数（默认 3）。0 = 不重试 */
  maxRetries?: number
  /** 初始退避延迟 ms（默认 1000） */
  baseDelayMs?: number
  /** 最大退避延迟 ms（默认 30000） */
  maxDelayMs?: number
  /** 每分钟最大请求数。不配置则不限制 */
  rateLimitPerMin?: number
```

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 4.2 更新 okx/client.ts（集成 withRetry + TokenBucket）

**上下文**：`OkxClient` 接入弹性层。

**修改要点**：
1. 构造函数新增 `retryConfig` 和 `bucket` 存储
2. `request()` 和 `requestWithProxy()` 用 `withRetry` 包装
3. HTTP 错误抛 `HttpError`

**验证**：
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

---

### 4.3 更新 sync.config.json（OKX request 配置段）

**上下文**：为 OKX 新增 `request` 配置段。

**修改**：在 OKX 块中新增：
```json
      "request": {
        "maxRetries": 3,
        "rateLimitPerMin": 60
      },
```

**验证**：手动检查 JSON 语法。

---

## 5. 全局验证

### 5.1 编译检查
```bash
npx tsc --noEmit -p src/data-storage/sync-engine/tsconfig.json
```

### 5.2 全量测试
```bash
npx vitest run src/data-storage/sync-engine/
```

### 5.3 自检清单
- [ ] 所有 spec scenario 有对应测试
- [ ] 无 `// TODO` 留空（grep 检查）
- [ ] 所有导出符号有 TSDoc 注释
- [ ] TokenBucket 和 withRetry 的 sleep 函数无竞态
- [ ] sync.config.json 字段名与 config.ts 类型一致
- [ ] `syncExchangeBatch` 中 feature detection 逻辑正确
- [ ] per-page save 不影响 Promise.all 并发模式
