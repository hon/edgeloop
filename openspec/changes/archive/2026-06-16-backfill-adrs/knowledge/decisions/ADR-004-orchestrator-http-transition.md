# ADR-004：编排层 Phase 2 使用 HTTP 过渡、proto 先行

> **状态**：已接受 | **日期**：2026-06-14 | **决策者**：CTO | **相关 ADR**：—

---

## 背景

架构文档描述编排层"通过 gRPC 调用下游工具"。Phase 2.2 实施时发现：Scanner 已是稳定的 HTTP 服务，强上 gRPC 需改造已稳定模块；Phase 2.2（编排层骨架）与 Phase 2.1（Agent Engine）无依赖关系。

## 决策

1. **交换 Phase 2.1 和 2.2 执行顺序**：pytdx 数据源接入（2.1）和编排层骨架（2.2）独立，先建编排层能更快建立接口契约
2. **proto 做契约、HTTP 做传输**：protobuf 定义接口标准（`scan.proto`、`engine.proto`），Phase 2 用 HTTP Client 调用，Phase 3+ 再升级为 gRPC
3. **`ToolDefinition` 从 Day 1 按最终形态定义**：为 LLM function calling 预留无损升级路径

## 备选方案

| 方案 | 优势 | 劣势 |
|------|------|------|
| gRPC 改造 Scanner | 真正的多语言 RPC | 需修改已稳定模块，回归风险 |
| **HTTP 过渡（采用）** | 零侵入、快速建立契约、Phase 3 可无损升级 | Phase 2 没有 gRPC 的类型安全优势 |
| 抽取公共包 | 复用性高 | 重构已稳定模块，短期成本高 |

## 影响范围

- `src/shared/proto/` — protobuf 接口定义（scan.proto、engine.proto）
- `src/shared/core-types/` — `ToolDefinition` 接口
- `src/ai-orchestrator/server/` — Fastify + HTTP Client 实现

## 相关领域

- [编排与AI](../INDEX.md#领域编排与-ai-orchestration)

## 后果

- ✅ Phase 2 快速交付，Scanner 零改造
- ✅ proto 文件作为跨团队合同，Phase 3 gRPC 升级时下游代码改动最小化
- ⚠️ Phase 2 期间没有 gRPC 的流式传输和双向通信能力
- ⚠️ HTTP → gRPC 升级时需要额外测试确保行为一致
