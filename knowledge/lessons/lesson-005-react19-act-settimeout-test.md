---
topic: "react-testing"
gotcha: "React 19 中 act() 不自动 flush setTimeout，macrotask 状态需显式等待"
related_skills: ["test-quality"]
domain: "orchestration-ai"
lesson_number: 5
created: 2026-06-08
updated: 2026-06-18
---

# React 19 中 act() 不 flush setTimeout 的 macrotask 状态更新

## 上下文

`useApiCall` hook 的测试中，需要对异步操作后的状态进行断言。使用 `@testing-library/react` 的 `renderHook` + `act` + `vi.useFakeTimers` 组合。

测试代码模式：

```typescript
const { result } = renderHook(() => useApiCall(fn))
await act(async () => { result.current.execute() })
expect(result.current.state.data).toBe('ok')
```

## 问题/现象

在 React 19 中，`act()` 包装的异步操作不会自动 flush `setTimeout` 回调产生的状态更新。`useApiCall` 内部使用 `setTimeout` 实现重试延迟：

```typescript
await new Promise((r) => setTimeout(r, delay))
setState({ ... }) // 这个状态更新不会被 act() 自动捕获
```

导致测试中断言时状态还是旧的，需要额外的 `await` 等待或使用 `waitFor` 轮询。

## 根因分析

React 18 的 `act()` 会批量 flush 微任务和 macrotask 队列。React 19 收紧了 `act()` 的实现，不再自动 flush `setTimeout` 产生的 macrotask 更新，要求测试代码显式等待这些异步边界。

## 结论/方案

### 推荐做法

在测试异步操作时，始终将 `execute()` 的 Promise 放在 `act()` 内 `await`：

```typescript
await act(async () => {
  await result.current.execute()  // 等待内部的 Promise 链完成
})
// 此时 setTimeout 回调已执行，状态已更新
expect(result.current.state.data).toBe('ok')
```

### 另一种方案：使用 waitFor 轮询

```typescript
result.current.execute()
await waitFor(() => {
  expect(result.current.state.data).toBe('ok')
})
```

`waitFor` 内部会轮询直到断言通过或超时，不依赖 `act` 的 flush 行为。

### 注意事项

- `vi.useFakeTimers` 与 `act` 的交互在 React 19 中更复杂，建议避免组合使用
- 如果使用 fake timers，用 `await vi.runAllTimersAsync()` 显式推进时间，并确保 Promise 链已消化

## 相关参考

- `apps/scanner/web/src/hooks/useApiCall.test.ts` — 测试中的 `await act(async () => { await result.current.execute() })` 模式
