## Why

`src/shared/proto/` 和 `src/shared/telemetry/` 是两个内容丰富的核心基础设施包，但缺少独立的 OpenSpec 设计规范。proto 定义了交易引擎和扫描器的 gRPC 服务契约，telemetry 提供了基于 OpenTelemetry + Prometheus 的可观测性基础设施（被 3 个服务使用）。缺少专用 Spec 导致架构守护者的文档-代码同步检查持续报告 WARN，且新的开发者缺少这两个包的设计决策参考文档。

## What Changes

1. **创建 `shared--proto/spec.md`** — 记录 gRPC 服务契约（TradingEngine + Scanner 的 proto 定义、消息类型、架构决策）
2. **创建 `shared--telemetry/spec.md`** — 记录可观测性基础设施（初始化流程、追踪、指标、Fastify 插件、gRPC 拦截器、公共 API）
3. **更新 `knowledge/INDEX.md`** — 在 shared 领域条目中追加这两个新 spec 的引用

## Capabilities

### New Capabilities

- `shared--proto`: gRPC 服务契约定义，包含 TradingEngine（ExecuteOrder, GetPositions）和 Scanner（Scan）两个 RPC 服务，共 8 个消息类型。作为跨语言/跨进程通信的契约标准。
- `shared--telemetry`: 基于 OpenTelemetry SDK + Prometheus 的可观测性基础设施，提供初始化、追踪上下文管理、HTTP 指标、Fastify 集成、gRPC 拦截器。

### Modified Capabilities

无。本次变更是新增 Spec，不修改任何现有需求。

## Impact

| 影响项 | 说明 |
|--------|------|
| 文件系统 | 新增 `openspec/specs/shared--proto/spec.md` 和 `openspec/specs/shared--telemetry/spec.md` |
| knowledge/INDEX.md | 追加两个新 Spec 的引用 |
| 代码 | 无影响 — 纯文档新增 |
