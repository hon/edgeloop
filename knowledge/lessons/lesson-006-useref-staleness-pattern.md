---
topic: "react-stale-closure"
gotcha: "useRef + useCallback 稳定回调引用 + 永远拿到最新值的标准模式"
related_skills: []
domain: "orchestration-ai"
lesson_number: 6
created: 2026-06-08
updated: 2026-06-18
---

# useRef + useCallback 避免 stale closure 的模式

## 上下文

`useApiCall` hook 的 `execute` 函数需要调用外部传入的 `fetcher`。如果 `execute` 的依赖数组包含 `fetcher`，则每次 `fetcher` 引用变化时（由于父组件 `useCallback` 重建），`execute` 也会重建，导致下游 `useEffect` 或子组件 `useMemo` 连锁反应。

## 问题/现象

标准的 React 闭包陷阱：如果 `execute` 没有在依赖数组里列出 `fetcher`，则闭包里捕获的 `fetcher` 引用是旧的（stale）。如果列出它，又导致 `execute` 引用不稳定，影响子组件 `React.memo` 等优化。

## 结论/方案

使用 `useRef` 持有最新值，`execute` 函数通过 `.current` 读取：

```typescript
const fetcherRef = useRef(fetcher)
fetcherRef.current = fetcher  // 每次 render 更新

const execute = useCallback(async () => {
  const result = await fetcherRef.current()  // 永远拿到最新的 fetcher
  // ...
}, [])  // 空依赖，execute 引用永远稳定
```

**关键点**：

1. `fetcherRef.current = fetcher` **在 render 阶段**执行（不在 effect 中），确保在 `execute` 被调用时 `.current` 已更新
2. `execute` 用 `useCallback(fn, [])` 保证引用稳定，不会导致下游连锁重建
3. 同样模式适用于 options、props 等任何可能过时的值

### 使用场景

- 需要稳定的回调引用（作为 props 传给子组件）
- 回调需要访问最新 props/state 的场景
- Hook 内部管理的异步操作需要在组件生命周期内保持一致性

## 相关参考

- `apps/scanner/web/src/hooks/useApiCall.ts` — `fetcherRef` 和 `retryRef` 的实际应用
