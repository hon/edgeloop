# Design: backfill-adrs

## Context

`knowledge/decisions/ADR-000-template.md` 定义了 ADR 格式。`meta/change-index.md` 记录了 9 条关键变更。从中精选 4 条影响最广的决策补录为正式 ADR。

## Goals / Non-Goals

**Goals:**
- 4 个 ADR 覆盖数据存储、表设计、跨语言通信、传输层策略四大领域
- 每个 ADR 包含完整的背景、决策、备选方案对比、后果分析
- `knowledge/INDEX.md` 领域条目从"暂无 ADR"更新为实际链接

**Non-Goals:**
- 不补录所有 9 条变更（5 条属于实现模式确认，不需独立 ADR）
- 不改变已有 ADR-000 模板

## 补录清单

| ADR | 主题 | 所属领域 | 来源变更 |
|-----|------|---------|---------|
| ADR-001 | DuckDB 作为本地分析型数据库 | 数据管道 | pytdx-source-integration |
| ADR-002 | Canonical + Provider-Native 两层表 | 数据管道/行情数据 | pytdx-source-integration + data-pipeline-restructure |
| ADR-003 | Python 子进程集成模式 | 数据管道 | pytdx-source-integration |
| ADR-004 | 编排层 HTTP 过渡 → gRPC 策略 | 编排与AI | ai-orchestrator-foundation |
