## Context

Phase 1 目录重构已完成，`src/shared/` 下现有 `core-types` 包。作为跨层共享基础设施，telemetry 包将遵循相同的包结构规范（tsup + TypeScript 6 + Vitest）。架构设计文档要求每个工具调用生成 `trace_id` 并在 gRPC metadata 中跨进程传递，最终由 Jaeger/Grafana Tempo 串联完整调用链。

目前项目仅有 REST/HTTP 通信（Scanner 后端 Fastify + 前端 Vite），尚无 gRPC 调用或跨语言服务。因此本次实现按以下优先级分期：
1. 核心 API（`TraceId` 生成、Span 操作、`AsyncLocalStorage` 上下文传播）
2. HTTP/Fastify 中间件（当前最实用的集成点）
3. gRPC 拦截器（定义接口 + stub 实现，等 gRPC 引入后完善）
4. Prometheus 指标（独立的 `/metrics` 端点暴露）

## Goals / Non-Goals

**Goals:**
- 提供 `src/shared/telemetry/` 包，包名 `@hon/trading-agents/telemetry`
- `trace_id` 生成（W3C TraceContext 兼容的 `traceparent` 格式）
- 基于 `AsyncLocalStorage` 的上下文传播——无需手动传递参数
- Fastify 中间件——自动为每个请求创建根 Span 并采集基础指标
- gRPC 拦截器接口定义 + 存根实现——自动注入 `trace_id` metadata、采集延迟分布
- Prometheus `prom-client` 集成——默认注册 `http_request_duration_ms` 和 `http_requests_total`
- 与 `shared/core-types` 一致的包配置（tsup、TypeScript、Vitest）

**Non-Goals:**
- 不引入 Jaeger/Grafana Tempo Collector 或任何后端存储
- 不修改现有模块代码——本包仅提供工具，集成点由各模块按需引入
- 不实现 OpenTelemetry SDK 的完整初始化——只提供工厂函数，由各 app 决定导出方式和端点
- 不涉及 Rust 侧的 OpenTelemetry（Phase 2 引入）

## Decisions

### 1. 基于 `@opentelemetry/api` 接口编程 vs 直接使用 SDK

**决定：** 核心层使用 `@opentelemetry/api` 抽象接口，SDK 仅在初始化时引入。

**理由：** 各层只需依赖 `@opentelemetry/api`（轻量、零开销），通过 `trace_id` 接口操作 Span 而无需耦合具体 SDK 实现。`AsyncLocalStorage` 上下文管理也封装在 SDK 初始化中，核心模块无感知。

### 2. `AsyncLocalStorage` 作为上下文传播机制

**决定：** 使用 Node.js 内置 `AsyncLocalStorage` 隐式传递 `trace_id` 和当前 Span。

**理由：** 避免函数签名污染。所有服务层无需显式传入 `trace_id` 参数，只需在入口处通过 ALS 设置上下文，内部代码通过 `getCurrentSpan()` / `getTraceId()` 获取。

不支持 `AsyncLocalStorage` 的运行时？本项目的目标是 Node.js 24，ALS 已稳定多年，不存在兼容性问题。

### 3. 导出策略：命名导出 vs 默认导出

**决定：** 所有工具函数使用命名导出，包入口提供 `initialize()` 一次性初始化函数。

```typescript
// 初始化（app 入口处调用一次）
import { initialize } from '@hon/trading-agents/telemetry'
initialize({ serviceName: 'scanner', metricsPort: 9090 })

// 其他模块获取当前 trace 上下文
import { getTraceId, getCurrentSpan } from '@hon/trading-agents/telemetry'
```

### 4. gRPC 拦截器设计时机

**决定：** 先定义拦截器接口类型和单元测试友好的纯函数实现，gRPC 具体拦截器适配器延迟到 Phase 2（引入 gRPC 时）实现。

**理由：** 当前项目无 gRPC 调用，无法端到端测试。先提供可独立验证的上下文注入核心逻辑（metadata 读写、`trace_id` 提取），gRPC 适配器代码极薄。

### 5. Prometheus 指标注册表

**决定：** 使用全局默认注册表（`prom-client` 默认行为），提供 `requestTracker` 便利函数自动记录请求耗时和计数。

**理由：** 当前项目单进程，全局注册表足够。未来多进程时可通过 `Registry.merge()` 或聚合端点解决。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| `@opentelemetry/api` 版本与 SDK 不兼容 | 锁定 `devDependencies` 版本范围，CI 中跑集成测试 |
| `prom-client` 默认指标过多（内存/GC 采集可能影响性能） | 默认仅注册 HTTP 请求指标，GC/内存指标设为可选参数 |
| `AsyncLocalStorage` 在异步边界（`Promise.all`、定时器）可能丢失上下文 | 使用 `AsyncLocalStorage.run()` 确保入口处绑定；在 fastify `onRequest` 钩子中调用 |
| 后续引入 gRPC 时拦截器接口可能需要调整 | 拦截器层抽象为策略模式（Strategy），gRPC 适配器实现同一接口 |

## Open Questions

- 是否需要 `@opentelemetry/exporter-prometheus` 导出 metrics，还是直接使用 `prom-client` 的 `/metrics` 端点？→ 使用 `prom-client` 直接暴露，更灵活、不绑定 OTEL 的 metrics 采集周期
- OKX/TickFlow 插件的 `createSource()` 是否需要自动注入 `trace_id`？→ 本次不涉及，留到实际集成时按需添加
