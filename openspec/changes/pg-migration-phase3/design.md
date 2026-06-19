## Context

Phase 0-2 构建了完整的双后端系统（DuckDB + PG）。Phase 3 移除 DuckDB，统一到 PG。

上游设计：`openspec/specs/global/postgresql-timescaledb-migration.md` §6.3, §8。

## Goals / Non-Goals

**Goals:**
- 编写 DuckDB → PG 全量迁移脚本（7 张表）
- 迁移执行 + 行数/精度校验
- 移除 DuckDB 依赖和代码
- 简化 DB_KIND 路由为仅 PG
- 所有测试通过

**Non-Goals:**
- 不删除 `.duckdb` 历史文件（保留作为备份）
- 不修改 Continuous Aggregate（未来优化）

## Decisions

### D1: 渐进式移除 vs 一步到位

选择渐进式：先写迁移脚本验证数据完整性，确认后再清理代码。避免数据丢失风险。

### D2: DuckDB 文件保留策略

迁移完成后 `.duckdb` 文件不删除，移到 `data/archive/` 作为冷备份。Phase 3 验证完成后 30 天可手动删除。

### D3: 测试适配

所有测试从 DuckDB mock 迁移到 PG 测试数据库（已在 Phase 1 设计 §7 中定义独立测试数据库策略）。

## Risks

| 风险 | 缓解 |
|------|------|
| 迁移过程数据丢失 | 只读源库 + 迁移后行数对比 |
| 精度损失 | 复用 Phase 0 精度验证脚本 |
| 测试环境需 Docker | CI 配置 TimescaleDB 服务容器 |
| DuckDB 回退需求 | `.duckdb` 文件保留 30 天；回退只需恢复依赖 |
