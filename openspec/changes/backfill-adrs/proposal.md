# Proposal: backfill-adrs

## Why

`meta/change-index.md` 记录了 9 条架构级变更的"为什么重要"，但缺少备选方案对比和决策后果分析。`knowledge/decisions/` 目前仅有模板文件。补录 ADR 将关键决策从"知道做了什么"升级为"理解为什么这样做"，为 AI 排查和新人 Onboarding 提供完整的决策上下文。

## What Changes

- **新增** `knowledge/decisions/ADR-001-duckdb-as-local-store.md` — DuckDB 选型决策
- **新增** `knowledge/decisions/ADR-002-canonical-provider-native-tables.md` — 两层表设计
- **新增** `knowledge/decisions/ADR-003-python-subprocess-integration.md` — Python 子进程模式
- **新增** `knowledge/decisions/ADR-004-orchestrator-http-transition.md` — 编排层传输层策略
- **更新** `knowledge/INDEX.md` 领域条目的「关键决策」从"暂无 ADR"改为 ADR 链接
- **更新** `knowledge-layer.md` §11.4 标记 ADR 补录完成

## Capabilities

### New Capabilities

*（本次变更不引入新 capability。）*

## Impact

| 影响范围 | 说明 |
|----------|------|
| `knowledge/decisions/` | 4 个新 ADR 文件 |
| `knowledge/INDEX.md` | 领域条目关键决策更新 |
