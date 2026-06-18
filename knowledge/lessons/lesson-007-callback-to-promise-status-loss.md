---
topic: "error-bridge"
gotcha: "回调到 Promise 桥接时，只传字符串导致 Promise 端结构化错误信息（status/headers）丢失"
related_skills: ["error-handling-guide"]
domain: "orchestration-ai"
lesson_number: 7
created: 2026-06-08
updated: 2026-06-18
---

# Callback → Promise 桥接时错误状态码信息丢失

## 上下文

在 Scanner 的错误处理与重试功能中，`scanAllStream` 使用回调模式报告错误：

```typescript
// scanAllStream 的回调签名
interface StreamCallbacks {
  onError?: (error: string) => void  // 只传递字符串消息
}
```

`useApiCall` hook 需要将 callback 风格的 API 桥接成 Promise，才能管理 loading/error/success 状态：

```typescript
new Promise<void>((resolve, reject) => {
  scanAllStream(params, {
    onError: (message) => reject(new Error(message)),
    // ...
  })
})
```

## 问题/现象

`useApiCall` hook 内部需要判断错误是否可重试来决定是否进入自动重试循环：

```typescript
const isRetryable =
  error instanceof TypeError ||
  (typeof (error as any).status === 'number' && (error as any).status >= 500)
```

但由于 `onError` 只传递字符串消息，桥接时 `reject(new Error(message))` 创建的 Error 对象**没有 `status` 属性**。`useApiCall` 判断 `err.status` 永远是 `undefined`，导致 `isRetryable` 始终为 `false`。

**结果**：`useApiCall` 的自动重试循环从未激活。第一次失败就直接进入 `needsManualRetry` 状态。API 层的 `withRetry`（在 `scanAllStream` 内部）正常工作了，但 UI 层的 auto-retry 状态机永远停在 `loading → error`，不会经过 `autoRetrying`。

## 根因分析

设计决策——`onError` 回调只传递字符串——在不需要下游处理错误元数据的场景下是合理的。但一旦需要把回调桥接到 Promise 链，丢失 `status`、`code` 等结构化信息就成为隐形的契约破坏。

## 结论/方案

### 方案 A（推荐）：回调携带结构化错误

```typescript
interface StreamError {
  message: string
  status?: number
  code?: string
}

interface StreamCallbacks {
  onError?: (error: StreamError) => void
}
```

桥接时保留结构化信息：

```typescript
onError: (err) => {
  const error = new Error(err.message)
  if (err.status) (error as any).status = err.status
  reject(error)
}
```

### 方案 B（当前实际做法）：不依赖 useApiCall 的自动重试

既然 API 层（`withRetry`）已经做了重试，`useApiCall` 退化为纯状态管理器（仅控制 loading/error/success），不依赖 `isRetryable` 判断。这样 callback 丢 status 也无影响，但 `autoRetrying` 状态在集成层永远不激活。

### 建议

设计回调接口时，如果下游调用模式不确定（callback 还是 Promise），优先传递结构化错误对象而非纯字符串。

## 相关参考

- `apps/scanner/web/src/hooks/useApiCall.ts` — `useApiCall` 的 `isRetryable` 判断逻辑
- `apps/scanner/web/src/api/scan.ts` — `StreamCallbacks.onError` 定义
- `apps/scanner/web/src/App.tsx` — callback → Promise 桥接处
