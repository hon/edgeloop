---
status: deprecated
deprecated_at: 2026-06-23
deprecated_reason: "此规范描述的是 Scanner UI（Dashboard 前端）的错误处理行为，已迁至正确的 apps--dashboard 域下"
superseded_by: "apps--dashboard--error-retry/spec.md"
---

# Dashboard 错误处理与重试规范

> 本文档已迁入 `apps--dashboard--error-retry/spec.md`（2026-06-23）。本历史版本保留以供引用。

## 概述

在现有 Scanner UI 基础上增加**系统自动重试**（指数退避）和**用户手动重试**能力。自动重试耗尽后，由用户通过 UI 按钮手动触发重试。

## 设计原则

- **幂等优先** — 重试仅用于幂等操作（GET、POST 全市场扫描），确保重复执行不产生副作用
- **渐进退避** — 自动重试使用指数退避，避免对服务端造成额外压力
- **用户可见** — 自动重试过程对用户透明但可见，不给用户"卡死"的感觉
- **手动兜底** — 自动重试耗尽后，用户仍可通过按钮重试

## 数据流

```
API 调用（fetchRules / scanAll / scanAllStream）
  │
  ├── 成功 ──→ 返回 data
  │
  └── 失败
       │
       ├── 不可重试错误 (4xx、其他) ──→ needsManualRetry=true
       │                                   └── UI 显示"重试"按钮
       │
       └── 可重试错误 (TypeError、5xx)
            └── 进入自动重试循环 (最多 maxRetries 次，指数退避)
                 ├── 第1次: sleep(baseDelay * 2^0)
                 │    ├── 成功 → 结束
                 │    └── 失败 → 继续
                 │         └── 第2次: sleep(baseDelay * 2^1)
                 │              ├── 成功 → 结束
                 │              └── 失败 → 继续 → ... 直到耗尽
                 │
                 └── 自动重试耗尽 → needsManualRetry=true
                                    └── UI 显示"重试"按钮
                                         └── 用户点击 → execute()（fresh start）
```

## 三层架构

### 第一层: `withRetry` 工具函数（`api/scan.ts`）

通用自动重试包装，适用于任意异步函数。

```typescript
/** 重试配置 */
interface RetryOptions {
  /** 最大自动重试次数（不含首次调用），默认 2 */
  maxRetries?: number
  /** 基础延迟（ms），默认 1000 */
  baseDelay?: number
  /** 每次重试前的回调 */
  onRetry?: (attempt: number, error: Error) => void
}

/** 判断错误是否可重试 */
function isRetryable(error: Error): boolean

/** 延迟工具 */
function sleep(ms: number): Promise<void>

/** 自动重试包装 */
function withRetry<T>(
  fn: () => Promise<T>,
  options?: RetryOptions,
): Promise<T>
```

**可重试错误判定** `isRetryable()`：

| 场景 | 错误类型 | 可重试 |
|------|---------|--------|
| 网络断连/DNS 失败 | `TypeError` | ✅ |
| 服务器错误 | HTTP 5xx (500, 502, 503) | ✅ |
| 客户端错误 | HTTP 4xx (400, 404, 422) | ❌ |
| 其他异常 | 一般 `Error` | ❌ |

**指数退避算法**：

```
delay(attempt) = baseDelay * 2^(attempt - 1)

attempt=1 → 1000ms
attempt=2 → 2000ms
attempt=3 → 4000ms  (如果 maxRetries=3)
```

### 第二层: `useApiCall` hook（新建 `hooks/useApiCall.ts`）

管理 API 调用的全生命周期状态。

```typescript
interface ApiCallState<T> {
  /** 成功返回的数据 */
  data: T | null
  /** 错误消息 */
  error: string | null
  /** 正在执行中（含自动重试） */
  loading: boolean
  /** 是否在自动重试阶段 */
  autoRetrying: boolean
  /** 当前是第几次自动重试（0 = 首次尝试失败刚进入重试；手动重试时重置为 0） */
  retryAttempt: number
  /** 是否需要用户手动点击重试 */
  needsManualRetry: boolean
}

function useApiCall<T>(
  fetcher: () => Promise<T>,
  options?: { retry?: RetryOptions },
): {
  /** 当前状态 */
  state: ApiCallState<T>
  /** 执行调用 / 手动重试 */
  execute: () => void
  /** 重置到初始状态 */
  reset: () => void
}
```

**状态转换图**：

```
初始
  │ execute()
  ▼
loading (autoRetrying=false, retryAttempt=0)
  │
  ├── 成功 → data, error=null, loading=false, autoRetrying=false
  │
  └── 失败
       │ isRetryable? ─── 否 ──→ needsManualRetry=true, loading=false
       │ 是
       ▼
       autoRetrying=true, retryAttempt++
         │ sleep(delay = baseDelay * 2^(retryAttempt-1))
         │ 重试 fetcher()
         │
         ├── 成功 → data, error=null, loading=false, autoRetrying=false
         │
         └── 失败
              │ retryAttempt < maxRetries? ── 是 ──→ 继续重试
              │ 否
              ▼
              needsManualRetry=true, loading=false, autoRetrying=false
                │ execute() (用户点击重试 — fresh start)
                ▼
                loading=true → 循环
```

> **手动重试 = fresh start**：用户点击"重试"按钮等同于首次点击"开始扫描"——`execute()` 会重置 `retryAttempt`、`autoRetrying`、`needsManualRetry` 等所有状态，**重新获得完整的自动重试能力**。这意味着手动重试后再失败，仍会走完整的一轮自动重试。

### 第三层: 组件集成

#### `api/scan.ts` 具体集成

- `handleFetch` 内部使用 `withRetry` 包装实际的 `fetch` 调用
- `fetchRules`、`scanAll` 自动获得重试能力（无需修改签名）
- `scanAllStream` 的 HTTP 连接建立阶段使用 `withRetry`，但 SSE 流建立后不自动重试

```typescript
// withRetry 默认值（可在调用处覆盖）
const DEFAULT_RETRY: RetryOptions = {
  maxRetries: 2,   // 默认 2 次自动重试
  baseDelay: 1000,
}

// handleFetch 接受 retryOptions 参数，不写死
async function handleFetch<T>(
  url: string,
  options?: RequestInit,
  retryOptions?: RetryOptions,
): Promise<T> {
  const retry = { ...DEFAULT_RETRY, ...retryOptions }

  return withRetry(async () => {
    const res = await fetch(url, options)
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      const err = new Error(extractErrorMessage(text) || `请求失败: ${res.status}`)
      ;(err as any).status = res.status
      throw err
    }
    return res.json()
  }, retry)
}
```

#### `App.tsx` 集成

```typescript
// 不同调用可使用不同的重试策略
const RULES_RETRY: RetryOptions = { maxRetries: 3, baseDelay: 500 }
const SCAN_RETRY: RetryOptions  = { maxRetries: 2, baseDelay: 1000 }

const App: FC = () => {
  // 规则列表（轻量请求，短延迟，多尝试）
  const rulesApi = useApiCall(() => fetchRules(), { retry: RULES_RETRY })

  // 扫描结果（重量操作，少重试）
  const scanApi = useApiCall(
    () => scanAllStream({ source, ruleType: selectedRule }, {
      onProgress: ({ scanned, total, matched }) => { ... },
      onMatched: (symbol) => { ... },
      onComplete: () => { ... },
    }),
    { retry: SCAN_RETRY },
  )

  // 初始化加载规则
  useEffect(() => { rulesApi.execute() }, [])

  const handleScan = () => scanApi.execute()

  // ...
}
```

#### `ScanResult.tsx` 错误态 UI

错误态细分为两种子状态：

| 状态 | 条件 | 展示 |
|------|------|------|
| `auto-retrying` | `autoRetrying=true` | "⏳ 重试中 (1/3)..." + 脉冲动画 |
| `manual-retry` | `needsManualRetry=true` | 错误消息 + "🔄 重试"按钮 |

> 无论可重试错误（5xx、网络错误）还是不可重试错误（4xx），最终都走到 `needsManualRetry=true`，让用户可以选择手动重试。

```tsx
// ScanResult 新增 props
interface Props {
  // ... 现有 props
  onRetry?: () => void
  autoRetrying?: boolean
  retryAttempt?: number
  maxRetries?: number
  needsManualRetry?: boolean
}
```

#### `ScanButton.tsx` 自动重试态

- `autoRetrying=true` 时按钮文字改为 `"⏳ 重试中 (1/3)"`
- 按钮保持 disabled，防止用户同时在手动操作

## 改动清单

| 文件 | 操作 |
|------|------|
| `apps/scanner/web/src/api/scan.ts` | 新增 `withRetry`、`sleep`、`isRetryable`；`handleFetch` 使用 `withRetry` |
| `apps/scanner/web/src/hooks/useApiCall.ts` | **新建** — `useApiCall` hook |
| `apps/scanner/web/src/types.ts` | 可能新增 `RetryOptions` 导出引用 |
| `apps/scanner/web/src/App.tsx` | 改用 `useApiCall` 管理 `fetchRules` 和扫描调用 |
| `apps/scanner/web/src/components/ScanResult.tsx` | 新增 `onRetry`、`autoRetrying` 等 props，渲染重试按钮 |
| `apps/scanner/web/src/components/ScanButton.tsx` | 显示自动重试进度文字 |
| `apps/scanner/web/src/App.css` | 新增重试按钮样式 |

## 测试策略

### 单元测试

| 测试目标 | 场景 | 验证点 |
|---------|------|--------|
| `withRetry` | 首次调用成功 | 返回正确结果 |
| `withRetry` | 可重试错误后成功 | 重试 N 次后成功 |
| `withRetry` | 不可重试错误（如 4xx） | 不重试，直接抛错 |
| `withRetry` | 耗尽自动重试 | 重试 maxRetries 次后抛错 |
| `withRetry` | 重试延迟递增 | 验证每次延迟约 baseDelay * 2^(attempt-1) |
| `isRetryable` | TypeError | 返回 true |
| `isRetryable` | 5xx 错误 | 返回 true |
| `isRetryable` | 4xx 错误 | 返回 false |

### Hook 测试

| 场景 | 验证点 |
|------|--------|
| 调用 `execute` 后 `loading=true` | 状态正确 |
| 成功后 `data` 有值、`error=null` | 状态正确 |
| 失败可重试时进入 `autoRetrying` | 状态转换正确 |
| 自动重试耗尽后 `needsManualRetry=true` | 状态转换正确 |
| `reset()` 后回到初始状态 | 状态正确 |

### 组件测试

| 组件 | 场景 | 验证点 |
|------|------|--------|
| `ScanResult` | `autoRetrying=true` | 显示 "重试中" 文字 |
| `ScanResult` | `needsManualRetry=true` | 显示重试按钮 |
| `ScanResult` | 点击重试按钮触发 `onRetry` | 回调被调用 |
| `ScanButton` | `autoRetrying=true` | 按钮文字含 "重试中 (x/y)" |
| `App` 集成 | 完整重试流程 | 自动重试 → 耗尽 → 手动重试 → 成功 |

## 验收场景

### API 层自动重试

- **SCENARIO** 网络错误后重试成功 — **WHEN** `handleFetch` 首次调用因 `TypeError` 失败 **THEN** 系统自动等待 `baseDelay * 2^0` 毫秒后重试 **AND** 重试成功后返回正确结果
- **SCENARIO** 5xx 后重试成功 — **WHEN** `handleFetch` 收到 502 响应 **THEN** 系统自动重试，重试成功时返回正常结果
- **SCENARIO** 4xx 不重试 — **WHEN** `handleFetch` 收到 400 响应 **THEN** 系统不自动重试，直接抛出错误
- **SCENARIO** 重试耗尽后抛出 — **WHEN** 连续 `maxRetries` 次可重试错误 **THEN** 系统停止重试，抛出最后一次错误
- **SCENARIO** 可配置最大重试次数 — **WHEN** 调用者指定 `maxRetries: 3` **THEN** 系统最多自动重试 3 次

### SSE 流连接阶段重试

- **SCENARIO** 连接阶段 5xx 自动重试后成功接收 SSE — **WHEN** `scanAllStream` 首次请求返回 502 **THEN** 系统自动重试请求 **AND** 第二次请求成功建立 SSE 连接后正常接收事件

### useApiCall 状态管理

- **SCENARIO** 初始状态为 idle — **WHEN** hook 初始化后 **THEN** 状态为 `{ loading: false, error: null, data: null, autoRetrying: false, needsManualRetry: false }`
- **SCENARIO** 调用 execute 后进入 loading — **WHEN** 调用 `execute()` **THEN** `state.loading` 为 true **AND** `state.autoRetrying` 为 false
- **SCENARIO** 可重试失败后进入 autoRetrying — **WHEN** fetcher 抛出可重试错误 **AND** 未达到 `maxRetries` **THEN** `state.autoRetrying` 为 true **AND** `state.retryAttempt` 递增
- **SCENARIO** 重试耗尽后 needsManualRetry — **WHEN** fetcher 持续失败直至自动重试耗尽 **THEN** `state.needsManualRetry` 为 true **AND** `state.loading` 为 false
- **SCENARIO** 手动重试为 fresh start — **WHEN** 用户点击手动重试按钮（调用 `execute()`）**THEN** 状态重置为 `loading: true` **AND** `retryAttempt` 重置为 0 **AND** 重试失败后重新获得完整自动重试能力
- **SCENARIO** reset 回到初始状态 — **WHEN** 调用 `reset()` **THEN** 所有状态回到初始值

### UI 重试交互

- **SCENARIO** 自动重试时显示进度 — **WHEN** `state.autoRetrying` 为 true **THEN** ScanButton 显示 "⏳ 重试中 (x/y)" 且 disabled **AND** ScanResult 进度条区域显示 "⏳ 重试中 (x/y)..."
- **SCENARIO** 自动重试耗尽后显示重试按钮 — **WHEN** `state.needsManualRetry` 为 true **THEN** ScanResult 的错误消息下方显示 "🔄 重试" 按钮 **AND** 点击按钮后重新执行扫描

## 非目标

- 不实现 SSE 流中断后的自动重连（流建立后中断意味着部分已扫描，重连导致重复）
- 不实现请求超时（`AbortController`）— 后续迭代
- 不引入外部状态管理库
- 不改变现有 API 签名和行为
