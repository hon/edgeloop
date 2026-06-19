## Why

PostgreSQL + TimescaleDB 迁移（`openspec/specs/global/postgresql-timescaledb-migration.md`）已通过评审。在进入 Phase 1（编码 PgWriter）之前，必须验证 PG schema 的行为与现有 DuckDB schema 在数值精度、查询性能、语法兼容性上的一致性。跳过此阶段存在返工风险——若 schema 不兼容在 Phase 1/2 才发现，将浪费数倍时间。

## What Changes

- **新增** `docker-compose.yml`：定义 PostgreSQL + TimescaleDB 本地开发容器
- **新增** `src/data-storage/sync-engine/migrations/001-init.sql`：7 张表的 PG 建表 SQL（含 TimescaleDB Hypertable）
- **新增** `scripts/phase0-verify.ts`：自动化验证脚本，覆盖 6 项检查
- **新增** `scripts/phase0-data-gen.ts`：测试数据生成器（100 万行 + 边缘数据）
- **新增** `package.json` scripts：`db:up`、`db:down`、`db:wait`、`db:migrate` 等

所有新增文件独立于现有代码，不修改任何已有文件。

## Capabilities

### New Capabilities
- `pg-schema-verify`: Phase 0 schema 兼容性验证工具集，包含 Docker 环境搭建、数据生成、基准测试、精度对比、语法验证

### Modified Capabilities
<!-- 无现有 spec 变更，Phase 0 为独立预验证阶段 -->

## Impact

- **新增依赖**：`postgres.js`（sync-engine/package.json，用于验证脚本连接 PG）
- **Docker**：需要本地 Docker 运行 `timescale/timescaledb:latest-pg17`
- **现有代码**：零修改，Phase 0 所有产物独立于现有业务流程
- **环境变量**：新增 `DATABASE_URL`（默认 `postgres://ta:ta_dev@localhost:5432/trading_agents`）
