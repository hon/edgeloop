## Context

`src/shared/` 目录下有 4 个包：`core-types`、`errors`、`proto`、`telemetry`。前两个已有专用 Spec（`shared--core-types`、`shared--errors`），后两个缺少。

- **proto** — gRPC 服务定义文件（TradingEngine + Scanner），当前作为契约标准使用，实际通信走 HTTP（Phase 2），计划 Phase 3+ 升级 gRPC
- **telemetry** — 基于 OpenTelemetry SDK + Prometheus 的可观测性基础设施，17 个公共导出，被 3 个 Fastify 服务使用

## Goals / Non-Goals

**Goals:**
- 为 `shared--proto` 创建完整的 spec：服务定义、消息类型、架构决策（proto 做契约/HTTP 做传输）
- 为 `shared--telemetry` 创建完整的 spec：公共 API、初始化流程、追踪、指标、插件集成
- 更新 `knowledge/INDEX.md` 追加引用

**Non-Goals:**
- 不修改 proto 或 telemetry 代码
- 不修改 README（它们已完善）
- 不涉及其他 shared 包

## Decisions

### Spec 命名
- `shared--proto/spec.md` — 遵循 `shared--{name}` 规约
- `shared--telemetry/spec.md` — 遵循 `shared--{name}` 规约

### 内容策略
- proto spec：聚焦服务契约定义 + 架构决策（ADR-004），不重复 README 的快速入门
- telemetry spec：聚焦公共 API 契约 + 各模块职责 + 使用模式，不重复 README 的示例代码

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| Spec 内容与 README 重叠 | Spec 聚焦"设计决策和接口契约"，README 聚焦"怎么用"，两者正交 |
| telemetry API 可能快速演进 | Spec 只记录稳定接口（initialize, setupTelemetry 等核心 API），内部实现细节留在代码 |
