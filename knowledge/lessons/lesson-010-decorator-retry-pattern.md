---
tags: [error-handling, decorator, retry, pattern, infrastructure, design]
related: [packages/market-data/src/retry.ts, openspec/specs/error-handling/spec.md]
date: 2026-06-08
importance: high
domain: [架构总览]
---

# 基础设施层错误处理使用装饰器模式而非修改接口

## 上下文

在 `packages/market-data/` 中实现通用错误处理时，需要为 `DataSourcePlugin` 的 REST 方法（`fetchHistorical`、`availableSymbols`）增加自动重试能力。接口已在多个消费者和插件实现中被使用（scanner, tickflow, okx 等）。

## 问题/现象

有 3 种实现路径可选：
1. 改 `DataSourcePlugin` 接口，加 `reconnect()` 等方法
2. 在每个插件内部自行实现重试
3. 装饰器模式：`withRetry(plugin)` 返回包装对象

## 根因分析

- 改接口会波及所有消费者（scanner + 未来 agent/broker），且每个消费者必须自己写重试循环
- 插件自行实现会在多个插件间重复代码，且 `subscribe()` 尚未实现（WebSocket），重连逻辑没有落地载体
- 装饰器模式不改接口、不侵入插件、消费者可选（不用则无）

## 结论/方案

采用装饰器模式：

```ts
// 包装 — 开箱即用
const plugin = withRetry(new OkxPlugin(config))

// 不包装 — 行为不变，零改动
const plugin = new OkxPlugin(config)
```

包装对象行为：
- `fetchHistorical()` / `availableSymbols()` → 带指数退避重试
- `connect()` / `disconnect()` / `subscribe()` / `unsubscribe()` → 直接透传
- `id` → getter 透传源插件 identity

**适用场景：** 当需要为已有接口增加通用横切关注点（重试、日志、缓存等），且不适合修改接口时，装饰器模式是最小侵入方案。

## 相关参考
- `packages/market-data/src/retry.ts`
- `openspec/specs/error-handling/spec.md`
