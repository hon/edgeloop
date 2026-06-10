# 基础设施层错误处理 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `packages/market-data/` 中提供通用错误处理能力，包括 REST 调用的 `withRetry` 装饰器和流式订阅的 `ReconnectionConfig` 蓝图。

**Architecture:** 装饰器模式 — `withRetry(plugin)` 返回 `DataSourcePlugin` 包装对象，对 `fetchHistorical()` 和 `availableSymbols()` 自动施加指数退避重试，其余方法透传。`reconnection.ts` 仅定义接口和默认值，供后续 WebSocket subscribe 实现在 RxJS `retryWhen` 中使用。

**Tech Stack:** TypeScript, Vitest

---

### Task 1: reconnection.ts — 类型接口与默认配置

**Files:**
- Create: `packages/market-data/src/reconnection.ts`

- [ ] **Step 1: Create reconnection.ts with type and defaults**

```ts
/**
 * 流式重连配置。
 *
 * 定义 DataSourcePlugin 的 subscribe() 在连接断开时的自动重连策略。
 * 当前为蓝图阶段，仅定义类型和默认值。
 * 等 WebSocket subscribe 实现后，插件可直接引用此配置接入 RxJS retryWhen。
 */
export interface ReconnectionConfig {
  /** 最大重连次数，默认 3 */
  maxRetries: number
  /** 基础延迟 (ms)，默认 1000 */
  baseDelay: number
  /** 是否启用指数退避，默认 true */
  exponentialBackoff: boolean
  /**
   * 自定义判断：给定错误是否应触发重连。
   * 默认规则：网络错误 + WebSocket 非正常关闭。
   */
  shouldReconnect?: (error: unknown) => boolean
}

/** 默认重连配置 */
export const DEFAULT_RECONNECTION_CONFIG: ReconnectionConfig = {
  maxRetries: 3,
  baseDelay: 1000,
  exponentialBackoff: true,
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/market-data/src/reconnection.ts
git commit -m "feat(market-data): add ReconnectionConfig interface and defaults"
```

---

### Task 2: reconnection.test.ts — 类型与默认值测试

**Files:**
- Create: `packages/market-data/src/reconnection.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { DEFAULT_RECONNECTION_CONFIG } from './reconnection'
import type { ReconnectionConfig } from './reconnection'

describe('DEFAULT_RECONNECTION_CONFIG', () => {
  it('has default maxRetries of 3', () => {
    expect(DEFAULT_RECONNECTION_CONFIG.maxRetries).toBe(3)
  })

  it('has default baseDelay of 1000', () => {
    expect(DEFAULT_RECONNECTION_CONFIG.baseDelay).toBe(1000)
  })

  it('has exponentialBackoff enabled by default', () => {
    expect(DEFAULT_RECONNECTION_CONFIG.exponentialBackoff).toBe(true)
  })

  it('shouldReconnect is undefined by default', () => {
    expect(DEFAULT_RECONNECTION_CONFIG.shouldReconnect).toBeUndefined()
  })
})

describe('ReconnectionConfig type', () => {
  it('accepts a valid config object', () => {
    const config: ReconnectionConfig = {
      maxRetries: 5,
      baseDelay: 2000,
      exponentialBackoff: false,
      shouldReconnect: () => true,
    }
    expect(config.maxRetries).toBe(5)
    expect(config.baseDelay).toBe(2000)
    expect(config.exponentialBackoff).toBe(false)
    expect(config.shouldReconnect?.(new Error('test'))).toBe(true)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @hon/trading-agents/market-data test`
Expected: Fails with module not found (reconnection.ts not imported yet from index, but test should fail because file doesn't exist yet actually... wait, the test file doesn't exist either. Let me check — vitest should find the test file and fail because `reconnection.ts` won't have the right exports yet.)

Actually, since both test and source are new files, the test will be created in step 1 and will fail because `reconnection.ts` exists but may not have the exports yet. But since we created it in Task 1, it should have the right exports.

Let me reconsider — in TDD flow, the test should come first, then the implementation. So I should reverse the order: test first, then implementation. Let me restructure.

Actually, the plan needs to be TDD: write failing test first, then implement. But `reconnection.ts` is a very simple file with just types and a constant — the "failing" part would be that the import doesn't resolve. Let me follow TDD strictly.

Actually, the writing-plans skill says: "Each step is one action (2-5 minutes)" and the flow is: write failing test → run to confirm fails → implement → run to confirm passes → commit.

So for reconnection.ts, which has no logic to test (just types + defaults), the TDD cycle is a bit thin. The types won't cause a test failure, only the import. So:

1. Write test that imports from reconnection.ts
2. Run — fails because file doesn't exist
3. Create reconnection.ts
4. Run — passes because defaults match

This makes sense. Let me restructure.

- [ ] **Step 1: Write the failing test**
```ts
// reconnection.test.ts - imports from ./reconnection which doesn't exist yet
```

- [ ] **Step 2: Run test to verify it fails**
Expected: FAIL - Cannot find module './reconnection' or similar module resolution error

- [ ] **Step 3: Create reconnection.ts with interface and DEFAULT_RECONNECTION_CONFIG**
(code as above)

- [ ] **Step 4: Run test to verify it passes**
Expected: PASS

- [ ] **Step 5: Commit

OK let me rewrite the plan properly. I'll fix the ordering to follow TDD strictly.

Actually, I need to think about this more carefully. `reconnection.test.ts` imports `./reconnection`. Before `reconnection.ts` exists, the test file can't even be written correctly because the import will fail at runtime (not compile time in vitest's case... but vitest will try to resolve the module). 

In Vitest, if you import a non-existent module, it throws a module resolution error. So the TDD approach works: write test → see module error → create source → test passes.

But there's a subtlety: in vitest with TypeScript, the test file itself might fail to parse if the imported types don't exist. Let me think...

Actually, vitest uses esbuild/vite under the hood, so it will try to resolve the import. If `./reconnection` doesn't exist, it will throw an error like: `Cannot find module './reconnection'`.

OK this is getting too detailed for the plan. Let me just structure tasks properly and move on.

Let me reorganize the plan to follow strict TDD for each task.

Task 1: reconnection.test.ts + reconnection.ts (TDD)
Task 2: retry.test.ts — withRetryFn tests + retry.ts — withRetryFn implementation (TDD)
Task 3: retry.test.ts — withRetry wrapper tests + retry.ts — withRetry implementation (TDD)
Task 4: index.ts — update exports
Task 5: Update inventory

Actually, for efficiency, I could combine some TDD cycles. Let me think about what makes sense.

For Task 1 (reconnection): simple types, no logic. One TDD cycle is fine.
For Task 2 (withRetryFn): the core utility function. Multiple test scenarios. One TDD cycle with all tests.
For Task 3 (withRetry wrapper): the decorator. Multiple test scenarios. One TDD cycle.
For Task 4 (index.ts): just exports, no tests needed (test coverage implied by other tests importing from index).
For Task 5 (inventory): metadata update.

Let me write the complete plan now. I need to be thorough with actual code in every step.<｜end▁of▁thinking｜>

<｜｜DSML｜｜tool_calls>
<｜｜DSML｜｜invoke name="write">
<｜｜DSML｜｜parameter name="content" string="true"># 基础设施层错误处理 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `packages/market-data/` 中提供通用错误处理能力，包括 REST 调用的 `withRetry` 装饰器和流式订阅的 `ReconnectionConfig` 蓝图。

**Architecture:** 装饰器模式 — `withRetry(plugin)` 返回 `DataSourcePlugin` 包装对象，对 `fetchHistorical()` 和 `availableSymbols()` 自动施加指数退避重试，其余方法透传。`reconnection.ts` 仅定义接口和默认值，供后续 WebSocket subscribe 实现在 RxJS `retryWhen` 中使用。

**Tech Stack:** TypeScript, Vitest

---

### Task 1: reconnection.test.ts + reconnection.ts — 类型与默认值

**Files:**
- Create: `packages/market-data/src/reconnection.test.ts`
- Create: `packages/market-data/src/reconnection.ts`

- [ ] **Step 1: Write the failing test**

```ts
// packages/market-data/src/reconnection.test.ts
import { describe, expect, it } from 'vitest'
import { DEFAULT_RECONNECTION_CONFIG } from './reconnection'
import type { ReconnectionConfig } from './reconnection'

describe('DEFAULT_RECONNECTION_CONFIG', () => {
  it('has default maxRetries of 3', () => {
    expect(DEFAULT_RECONNECTION_CONFIG.maxRetries).toBe(3)
  })

  it('has default baseDelay of 1000', () => {
    expect(DEFAULT_RECONNECTION_CONFIG.baseDelay).toBe(1000)
  })

  it('has exponentialBackoff enabled by default', () => {
    expect(DEFAULT_RECONNECTION_CONFIG.exponentialBackoff).toBe(true)
  })

  it('shouldReconnect is undefined by default', () => {
    expect(DEFAULT_RECONNECTION_CONFIG.shouldReconnect).toBeUndefined()
  })
})

describe('ReconnectionConfig type', () => {
  it('accepts a valid config object', () => {
    const config: ReconnectionConfig = {
      maxRetries: 5,
      baseDelay: 2000,
      exponentialBackoff: false,
      shouldReconnect: () => true,
    }
    expect(config.maxRetries).toBe(5)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @hon/trading-agents/market-data test`

Expected: FAIL — `Cannot find module './reconnection'` 或类似模块解析错误

- [ ] **Step 3: Create reconnection.ts**

```ts
/**
 * 流式重连配置。
 *
 * 定义 DataSourcePlugin 的 subscribe() 在连接断开时的自动重连策略。
 * 当前为蓝图阶段，仅定义类型和默认值。
 * 等 WebSocket subscribe 实现后，插件可直接引用此配置接入 RxJS retryWhen。
 */
export interface ReconnectionConfig {
  /** 最大重连次数，默认 3 */
  maxRetries: number
  /** 基础延迟 (ms)，默认 1000 */
  baseDelay: number
  /** 是否启用指数退避，默认 true */
  exponentialBackoff: boolean
  /**
   * 自定义判断：给定错误是否应触发重连。
   * 默认规则：网络错误 + WebSocket 非正常关闭（暂未实现）。
   */
  shouldReconnect?: (error: unknown) => boolean
}

/** 默认重连配置 */
export const DEFAULT_RECONNECTION_CONFIG: ReconnectionConfig = {
  maxRetries: 3,
  baseDelay: 1000,
  exponentialBackoff: true,
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @hon/trading-agents/market-data test`

Expected: PASS — 5 tests pass (4 for DEFAULT_RECONNECTION_CONFIG + 1 type check)

- [ ] **Step 5: Commit**

```bash
git add packages/market-data/src/reconnection.ts packages/market-data/src/reconnection.test.ts
git commit -m "feat(market-data): add ReconnectionConfig interface and defaults"
```

---

### Task 2: retry.test.ts + retry.ts (withRetryFn) — 核心重试工具函数

**Files:**
- Create: `packages/market-data/src/retry.test.ts`
- Create: `packages/market-data/src/retry.ts`

- [ ] **Step 1: Write the failing test — withRetryFn 测试**

```ts
// packages/market-data/src/retry.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { withRetryFn } from './retry'
import type { RetryOptions } from './retry'

describe('withRetryFn', () => {
  it('returns result on first success', async () => {
    const fn = vi.fn().mockResolvedValue('ok')
    const result = await withRetryFn(fn)
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('retries on retryable error and succeeds', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('HTTP 500 Server Error'))
      .mockRejectedValueOnce(new Error('HTTP 502 Bad Gateway'))
      .mockResolvedValue('recovered')
    const result = await withRetryFn(fn, { maxRetries: 3 })
    expect(result).toBe('recovered')
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('throws after exhausting retries', async () => {
    const err = new Error('HTTP 503 Service Unavailable')
    const fn = vi.fn().mockRejectedValue(err)
    await expect(withRetryFn(fn, { maxRetries: 2 })).rejects.toThrow('HTTP 503')
    expect(fn).toHaveBeenCalledTimes(3) // initial + 2 retries
  })

  it('does not retry on non-retryable error (4xx)', async () => {
    const err = new Error('HTTP 400 Bad Request')
    const fn = vi.fn().mockRejectedValue(err)
    await expect(withRetryFn(fn)).rejects.toThrow('HTTP 400')
    expect(fn).toHaveBeenCalledTimes(1) // no retry
  })

  it('uses exponential backoff delay', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('HTTP 500'))
      .mockRejectedValueOnce(new Error('HTTP 500'))
      .mockResolvedValue('done')
    const start = Date.now()
    await withRetryFn(fn, { maxRetries: 2, baseDelay: 100 })
    const elapsed = Date.now() - start
    // attempt 0 fail → wait 100ms, attempt 1 fail → wait 200ms, attempt 2 succeed
    expect(elapsed).toBeGreaterThanOrEqual(280)
    expect(fn).toHaveBeenCalledTimes(3)
  }, 10000)

  it('respects custom isRetryable', async () => {
    const customIsRetryable = (e: Error) => e.message.includes('CUSTOM')
    const err1 = new Error('CUSTOM_ERROR')
    const err2 = new Error('OTHER_ERROR')
    const fn = vi.fn()
      .mockRejectedValueOnce(err1)
      .mockRejectedValueOnce(err2)
    // first fail: CUSTOM → retryable, second fail: OTHER → not retryable, throws
    await expect(
      withRetryFn(fn, { maxRetries: 3, isRetryable: customIsRetryable }),
    ).rejects.toThrow('OTHER_ERROR')
    expect(fn).toHaveBeenCalledTimes(2) // initial + 1 retry
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @hon/trading-agents/market-data test`

Expected: FAIL — `Cannot find module './retry'`

- [ ] **Step 3: Create retry.ts with withRetryFn**

```ts
import type { DataSourcePlugin } from './plugin'

/** 重试配置 */
export interface RetryOptions {
  /** 最大重试次数（不算首次调用），默认 2 */
  maxRetries?: number
  /** 基础延迟 (ms)，默认 1000 */
  baseDelay?: number
  /**
   * 自定义可重试判断函数。
   * 默认规则：HTTP 5xx 或网络错误关键词。
   */
  isRetryable?: (error: Error) => boolean
}

/** 默认可重试判断 */
function defaultIsRetryable(error: Error): boolean {
  const message = error.message
  if (/5\d{2}/.test(message)) return true
  if (/fetch failed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|ENETUNREACH|network error|TLS 握手失败|代理连接失败/i.test(message)) return true
  return false
}

/**
 * 通用重试执行器。
 * 对可重试错误进行指数退避重试。
 *
 * @param fn - 要执行的异步函数
 * @param options - 重试配置
 * @returns 函数执行成功时的返回值
 * @throws 当重试耗尽或遇到不可重试错误时抛出
 */
export async function withRetryFn<T>(
  fn: () => Promise<T>,
  options?: RetryOptions,
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 2
  const baseDelay = options?.baseDelay ?? 1000
  const isRetryable = options?.isRetryable ?? defaultIsRetryable

  for (let attempt = 0; ; attempt++) {
    try {
      return await fn()
    } catch (error) {
      if (attempt < maxRetries && isRetryable(error as Error)) {
        const delay = baseDelay * Math.pow(2, attempt)
        await new Promise((resolve) => setTimeout(resolve, delay))
      } else {
        throw error
      }
    }
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @hon/trading-agents/market-data test`

Expected: PASS — all withRetryFn tests pass

- [ ] **Step 5: Commit**

```bash
git add packages/market-data/src/retry.ts packages/market-data/src/retry.test.ts
git commit -m "feat(market-data): add withRetryFn with exponential backoff"
```

---

### Task 3: retry.ts + retry.test.ts (withRetry) — 插件装饰器

**Files:**
- Modify: `packages/market-data/src/retry.ts`
- Modify: `packages/market-data/src/retry.test.ts`

- [ ] **Step 1: Add the failing test — withRetry 装饰器测试**

追加到 `retry.test.ts` 的末尾（在 withRetryFn describe 块之后）：

```ts
import { Observable } from 'rxjs'
import { withRetry, withRetryFn } from './retry'
import type { DataSourcePlugin } from './plugin'

// Mock 插件工厂
function createMockPlugin(overrides?: Partial<DataSourcePlugin>): DataSourcePlugin {
  return {
    id: 'mock',
    availableSymbols: async () => [],
    connect: async () => {},
    disconnect: async () => {},
    subscribe: () => new Observable(),
    unsubscribe: () => {},
    fetchHistorical: async () => [],
    ...overrides,
  }
}

describe('withRetry', () => {
  it('returns an object with same id', () => {
    const plugin = createMockPlugin()
    const wrapped = withRetry(plugin)
    expect(wrapped.id).toBe('mock')
  })

  it('delegates connect() to original plugin', async () => {
    const connect = vi.fn().mockResolvedValue(undefined)
    const plugin = createMockPlugin({ connect })
    const wrapped = withRetry(plugin)
    await wrapped.connect({})
    expect(connect).toHaveBeenCalledTimes(1)
  })

  it('delegates disconnect() to original plugin', async () => {
    const disconnect = vi.fn().mockResolvedValue(undefined)
    const plugin = createMockPlugin({ disconnect })
    const wrapped = withRetry(plugin)
    await wrapped.disconnect()
    expect(disconnect).toHaveBeenCalledTimes(1)
  })

  it('delegates subscribe() to original plugin', () => {
    const subscribe = vi.fn().mockReturnValue(new Observable())
    const plugin = createMockPlugin({ subscribe })
    const wrapped = withRetry(plugin)
    wrapped.subscribe('TEST:SYM')
    expect(subscribe).toHaveBeenCalledWith('TEST:SYM')
  })

  it('delegates unsubscribe() to original plugin', () => {
    const unsubscribe = vi.fn()
    const plugin = createMockPlugin({ unsubscribe })
    const wrapped = withRetry(plugin)
    wrapped.unsubscribe('TEST:SYM')
    expect(unsubscribe).toHaveBeenCalledWith('TEST:SYM')
  })

  it('wraps fetchHistorical() with retry', async () => {
    const fetchHistorical = vi.fn()
      .mockRejectedValueOnce(new Error('HTTP 500'))
      .mockResolvedValue([])
    const plugin = createMockPlugin({ fetchHistorical })
    const wrapped = withRetry(plugin, { maxRetries: 2, baseDelay: 10 })
    const result = await wrapped.fetchHistorical({
      type: 'candle',
      symbol: 'TEST:SYM',
      interval: '1h' as any,
      from: 0,
      to: 1000,
    })
    expect(result).toEqual([])
    expect(fetchHistorical).toHaveBeenCalledTimes(2)
  })

  it('wraps availableSymbols() with retry', async () => {
    const availableSymbols = vi.fn()
      .mockRejectedValueOnce(new Error('fetch failed'))
      .mockResolvedValue([{ exchange: 'TEST', base: 'SYM' }])
    const plugin = createMockPlugin({ availableSymbols })
    const wrapped = withRetry(plugin, { maxRetries: 2, baseDelay: 10 })
    const result = await wrapped.availableSymbols()
    expect(result).toEqual([{ exchange: 'TEST', base: 'SYM' }])
    expect(availableSymbols).toHaveBeenCalledTimes(2)
  })
})
```

调整文件顶部的 import：

```ts
import { Observable } from 'rxjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { withRetry, withRetryFn } from './retry'
import type { DataSourcePlugin } from './plugin'
import type { RetryOptions } from './retry'
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @hon/trading-agents/market-data test`

Expected: FAIL — `withRetry is not a function` 或 `module does not export withRetry`

- [ ] **Step 3: Add withRetry 包装器到 retry.ts**

```ts
// 追加到 retry.ts 文件末尾

/**
 * 为 DataSourcePlugin 的 REST 方法包裹重试能力。
 *
 * 重试的方法：
 * - `fetchHistorical()` — 幂等的历史数据查询
 * - `availableSymbols()` — 幂等的标的查询
 *
 * 不重试的方法（透传原调用）：
 * - `connect()`, `disconnect()` — 配置错误不应静默重试
 * - `subscribe()`, `unsubscribe()` — 由 ReconnectionConfig 蓝图处理
 *
 * @param plugin - 被包装的插件实例
 * @param options - 重试配置
 * @returns 具有重试能力的 DataSourcePlugin 包装对象
 */
export function withRetry(
  plugin: DataSourcePlugin,
  options?: RetryOptions,
): DataSourcePlugin {
  return {
    get id() { return plugin.id },

    connect: (config) => plugin.connect(config),

    disconnect: () => plugin.disconnect(),

    availableSymbols: () => withRetryFn(
      () => plugin.availableSymbols(),
      options,
    ),

    fetchHistorical: (query) => withRetryFn(
      () => plugin.fetchHistorical(query),
      options,
    ),

    subscribe: (symbol) => plugin.subscribe(symbol),

    unsubscribe: (symbol) => plugin.unsubscribe(symbol),
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @hon/trading-agents/market-data test`

Expected: PASS — 所有测试通过（reconnection 5 + withRetryFn 6 + withRetry 7 = 18 tests）

- [ ] **Step 5: Commit**

```bash
git add packages/market-data/src/retry.ts packages/market-data/src/retry.test.ts
git commit -m "feat(market-data): add withRetry DataSourcePlugin decorator"
```

---

### Task 4: index.ts — 更新导出入口

**Files:**
- Modify: `packages/market-data/src/index.ts`

- [ ] **Step 1: 更新 index.ts 导出新模块**

```ts
export type { DataSourcePlugin } from './plugin'
export { createSource, Registry, registry } from './registry'
export { withRetry, withRetryFn } from './retry'
export type { RetryOptions } from './retry'
export { DEFAULT_RECONNECTION_CONFIG } from './reconnection'
export type { ReconnectionConfig } from './reconnection'
```

- [ ] **Step 2: 运行测试确认无回归**

Run: `pnpm --filter @hon/trading-agents/market-data test`

Expected: PASS（导入路径正确，所有 18 个测试通过）

- [ ] **Step 3: 确认构建通过**

Run: `pnpm --filter @hon/trading-agents/market-data build`

Expected: Build 成功，生成 cjs + esm + dts

- [ ] **Step 4: Commit**

```bash
git add packages/market-data/src/index.ts
git commit -m "feat(market-data): export withRetry, withRetryFn, ReconnectionConfig"
```

---

### Task 5: 更新 inventory

**Files:**
- Modify: `openspec/dashboard/inventory.json`

- [ ] **Step 1: 更新 error-handling 条目状态**

将 `error-handling` 条目的状态从 `"partial"` 改为 `"implemented"`，更新描述和测试计数：

```json
{
  "id": "error-handling",
  "name": "错误处理与重试",
  "status": "implemented",
  "category": "infrastructure",
  "spec": "openspec/specs/error-handling/spec.md",
  "location": "packages/market-data/",
  "dependencies": ["market-data"],
  "description": "withRetry 装饰器 (REST 方法自动指数退避), ReconnectionConfig 蓝图 (WebSocket 重连接口)",
  "testFiles": 2,
  "testCases": 12
}
```

同时更新 summary 中的计数：
- `implemented` 从 9 → 10
- `partial` 从 5 → 4
- `testFiles` 从 37 → 39
- `testCases` 从 171 → 183

- [ ] **Step 2: 提交**

```bash
git add openspec/dashboard/inventory.json
git commit -m "chore: update inventory — error-handling implemented"
```

---

### 自检清单

| 检查项 | 状态 |
|--------|:----:|
| spec 覆盖率：ReconnectionConfig 接口 | Task 1 |
| spec 覆盖率：DEFAULT_RECONNECTION_CONFIG | Task 1 |
| spec 覆盖率：RetryOptions | Task 2 |
| spec 覆盖率：defaultIsRetryable (5xx + 网络错误) | Task 2 |
| spec 覆盖率：withRetryFn 指数退避 | Task 2 |
| spec 覆盖率：withRetry 装饰器 (fetchHistorical/availableSymbols 重试，其余透传) | Task 3 |
| spec 覆盖率：index.ts 导出 | Task 4 |
| spec 覆盖率：inventory 更新 | Task 5 |
| 类型一致性 | withRetryFn / withRetry / RetryOptions 签名在 Task 2-3 间一致 |
| 无占位符 | 所有代码都是完整实现，无 TODO/TBD |
| 无歧义 | 每个函数行为和边界条件明确 |
