## Why

`packages/market-data/` 的规范中的"错误处理"一节标注为"（待定）"，缺乏通用错误处理能力。现有重试逻辑分散在各消费者层（scanner backend 的 fetchWithRetry、scanner frontend 的 withRetry），基础设施层没有统一的抽象。

## What Changes

- 新增 `withRetry` 装饰器，为 DataSourcePlugin 的 REST 方法自动施加指数退避重试
- 新增 `withRetryFn` 通用重试工具函数
- 新增 `ReconnectionConfig` 接口和默认值（WebSocket 重连蓝图）
- 新增 `retry.test.ts`（13 个测试）和 `reconnection.test.ts`（5 个测试）

## Capabilities

### New Capabilities
- `error-handling`: packages/market-data/ 的错误处理基础设施
  - `withRetry(plugin)` — 装饰器模式，重试 REST 方法
  - `withRetryFn()` — 通用异步重试执行器
  - `ReconnectionConfig` — 流式重连配置蓝图

### Modified Capabilities

- `market-data` — package 新增导出：withRetry, withRetryFn, RetryOptions, ReconnectionConfig, DEFAULT_RECONNECTION_CONFIG

## Impact

- `packages/market-data/src/retry.ts` — 新建（96 行）
- `packages/market-data/src/retry.test.ts` — 新建（147 行）
- `packages/market-data/src/reconnection.ts` — 新建（27 行）
- `packages/market-data/src/reconnection.test.ts` — 新建（33 行）
- `packages/market-data/src/index.ts` — 修改导出
- `packages/market-data/package.json` — 新增 @types/node 依赖
- `packages/market-data/tsconfig.json` — 新增 types: ["node"]
