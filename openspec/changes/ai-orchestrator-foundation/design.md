## Context

架构总览（`openspec/specs/global/architecture-overview.md`）定义 Phase 2.2 为"编排层（普通版）— Fastify 服务 + 硬编码路由 + gRPC 调用下游工具"，前置条件为"下游工具接口定义完成"。

当前项目中 Scanner、data-storage、market-interface 等模块已就绪，但缺少：
- 统一的入口网关（编排层）
- 跨层调用的接口契约（ToolDefinition、protobuf）
- 共享的基础设施（统一错误码）

详细设计文档：`openspec/specs/global/ai-orchestrator-foundation.md`

## Goals / Non-Goals

**Goals:**
- 落地 ToolDefinition 接口（架构文档 §6.3），作为所有层工具调用的统一契约
- 建立 protobuf 接口契约（.proto 文件）作为跨层调用标准
- 实现统一错误码体系（`1xxxx~9xxxx` 按层编码）
- 初始化 `ai-orchestrator/server/` Fastify 服务骨架
- 对接现有 Scanner（HTTP Client），实现 `POST /api/v1/scan[/stream]` 路由
- 定义 trading-engine 工具接口 stub（proto + ToolDefinition + mock）

**Non-Goals:**
- 不做 Agent Engine（Phase 2.1）— 独立在 2.2 之后实施
- 不做 trading-engine 全功能实现（Phase 2.3）— 仅定义接口 stub
- 不上真 gRPC 传输层 — Phase 2 用 HTTP/memory，Phase 3 引入
- 不改造 Dashboard（Phase 2.4）— 端到端集成后续做

## Decisions

### 决策 1：proto 做接口契约，Phase 2 先用 HTTP/内存传输

- **接口契约**：用 protobuf 定义 Service 和 Message；Phase 2 手写匹配的 TS 类型，不上 buf 代码生成
- **传输层**：Scanner 调用走 HTTP Client，trading-engine 调用走内存 stub
- **原因**：现有 Scanner 是 HTTP 服务且已稳定，强上 gRPC 需改造已稳定模块；接口契约先行、传输层后上
- **架构偏差**：architecture-overview.md §6.1 描述 Phase 2 编排层"通过 gRPC 调用下游工具"，本文档选择 HTTP/stub 作为过渡方案。此偏差将在 2.2 完成后回写架构文档

### 决策 2：按职责分包

- `shared/errors/` — 独立 pnpm 包，导出 ErrorCodes + AppError
- `shared/proto/` — 仅 .proto 源文件目录，非 pnpm 包（Phase 3 引入 buf 后升级为独立包）
- `ai-orchestrator/server/` — 独立 pnpm 包，依赖 `errors`
- ToolDefinition 放在 `shared/core-types/` — 跨层共享，不归属任何一层

### 决策 3：Scanner 通过 HTTP Client 集成

- Orchestrator 调 Scanner 现有 `POST /scan`（指定标的）、`POST /api/scan-all`（全量同步）、`POST /api/scan-all/stream`（全量 SSE）
- 零侵入，Scanner 不需要任何改动
- SSE 代理需处理客户端断开、Scanner 异常、Orchestrator 重启等场景

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| gRPC proto 与真实实现不匹配 | proto 定义与 ToolDefinition 对应；2.3 实现时验证契约一致性 |
| .proto 与手写 TS 类型不同步 | 代码审查时对比 proto 与 TS 类型；Phase 3 引入 buf 自动生成后解决 |
| 与架构文档"gRPC"预期不一致 | 设计中明确记录此偏差及 Phase 3 升级路径；完成后回写架构文档 |
| Scanner HTTP API 接口变化 | Scanner 路由已有测试覆盖；变更时 Orchestrator 同步更新 client |
