## Context

当前 `packages/market-data/` 没有通用错误处理能力。`DataSourcePlugin` 接口定义之后，错误处理规范一直标注为"（待定）"。实际使用中，scanner 层自己实现了 `fetchWithRetry`（后端）和 `withRetry`（前端），但基础设施层缺乏统一抽象。

## Design

采用装饰器模式：`withRetry(plugin)` 返回 `DataSourcePlugin` 包装对象，`fetchHistorical()` 和 `availableSymbols()` 自动附带指数退避重试，其余方法直接透传。

流式重连（WebSocket subscribe）当前尚未实现，因此 `ReconnectionConfig` 仅定义接口和默认值，作为供后续实现的蓝图。

## Goals / Non-Goals

**Goals:**
- 基础设施层提供通用 `withRetry` 装饰器
- 消费者（scanner/agent）一行代码获得重试能力：`withRetry(plugin)`
- 可定制的重试策略（maxRetries, baseDelay, isRetryable）
- 为未来 WebSocket subscribe 重连提供类型蓝图

**Non-Goals:**
- 不改动 DataSourcePlugin 接口
- 不改动 Registry
- 不实现实际 WebSocket 重连逻辑
- 不涉及现有插件的内部修改
- 不强制迁移 scanner 层现有的 `fetchWithRetry`

## Decisions

| 决策 | 选择 | 备选方案 | 理由 |
|------|------|----------|------|
| 架构模式 | 装饰器 `withRetry(plugin)` | 改接口 / 插件自实现 | 不改接口，不侵入，消费者可选 |
| REST 重试 | withRetryFn 指数退避 | 固定间隔 | 最小化对服务端的突发压力 |
| 可重试判断 | 默认 5xx + 网络错误，可自定义 | 仅默认 | 常见场景开箱即用 + 灵活 |
| 流式重连 | 仅蓝图（接口+默认值） | 立即实现 RxJS retryWhen | subscribe 尚未实现，无落地载体 |
| 方法筛选 | fetchHistorical + availableSymbols 重试，其余透传 | 全部加 / 全部不加 | 幂等读操作值得重试，非幂等操作不重试 |
