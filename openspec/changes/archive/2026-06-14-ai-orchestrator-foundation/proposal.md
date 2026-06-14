## Why

编排层（ai-orchestrator）是打通各层的关键集成骨架。当前项目中各模块（Scanner、data-storage、trading-engine）以独立服务运行，缺乏统一的入口网关和跨层调用契约。按照架构总览（`architecture-overview.md`）的 Phase 2 规划，需要先搭建编排层骨架和共享基础设施，为后续 Agent Engine（Phase 2.1）和 trading-engine（Phase 2.3）提供明确的集成契约。

## What Changes

1. **新增 `shared/errors/` 包** — 统一错误码体系（`1xxxx~9xxxx` 按层编码），`AppError` 错误类
2. **新增 `shared/proto/` 目录** — protobuf 接口契约（`scan.proto`、`engine.proto`），作为跨层调用的接口标准
3. **新增 `ToolDefinition` 接口** — 架构文档 §6.3 设计的核心抽象，放在 `shared/core-types/` 中
4. **新增 `ai-orchestrator/server/` 包** — Fastify 服务骨架：健康检查、遥测集成、路由注册框架
5. **新增 `POST /api/v1/scan[/stream]` 路由** — 通过 HTTP Client 对接现有 Scanner 的扫描接口
6. **新增 trading-engine stub** — `execute_order`、`get_position` 的接口定义 + mock 实现，供 Phase 2.3 替换

## Capabilities

### New Capabilities

- `shared--errors`: 统一错误码体系和 AppError 错误类，所有层共享
- `ai-orchestrator--server`: 编排层 Fastify 服务骨架，包含健康检查、遥测集成、路由注册框架

### Modified Capabilities

- `shared--core-types`: 新增 `ToolDefinition` 和 `JSONSchema` 接口定义

## Impact

- **新增 3 个包/目录**: `shared/errors/`（pnpm 包）、`shared/proto/`（.proto 源文件）、`ai-orchestrator/server/`（pnpm 包）
- **修改 1 个已有包**: `shared/core-types/` 新增 `tool-definition.ts`
- **修改配置文件**: `pnpm-workspace.yaml` 添加 `src/ai-orchestrator/*`、根 `package.json` 添加 orchestrator 脚本
- **零侵入现有运行时**: Scanner、data-storage、market-interface 均无需修改
