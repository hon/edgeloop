# AI 编排层 (Orchestration Layer)

> 跨层调度的普通编排 → 渐进引入 AI。当前 Phase 2：Fastify 服务 + 硬编码路由，通过 `DB_KIND` 环境变量支持 DuckDB/PostgreSQL 双存储后端。

## 当前状态

| 阶段 | 描述 | 状态 |
|------|------|------|
| Phase 2 | Fastify 服务 + 硬编码路由 + 下游工具调用 | ✅ 已实现 |
| Phase 4 | LLM 网关 + Agent 运行时 + 策略路由器 | 📋 待开发 |

## 代码入口

服务实现在 `server/` 子目录中，详见 [server/README.md](./server/README.md)。

## 关联文档

- [编排层演化策略](../../openspec/specs/global/architecture-overview.md#6-编排层策略从普通编排到-ai-原生)
- [编排层基础设施规范](../../openspec/specs/ai-orchestrator--server/spec.md)
- [PostgreSQL + TimescaleDB 迁移设计](../../openspec/specs/global/postgresql-timescaledb-migration.md)
