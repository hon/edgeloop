# Proposal

## Why

新建空数据库并执行 sync-engine 迁移时，`001-init.sql` 中的 `strategies.user_id` 外键引用了 `users(id)`，但 `users` 表的 DDL 位于 `src/ai-orchestrator/server/migrations/002-users.sql`，不在 sync-engine 迁移扫描目录中。结果是 `Writer.initialize()`、`pnpm db:migrate` 和集成测试在全新数据库上都会报 `relation "users" does not exist`，`market-interface/data` 与 `data-storage/sync-engine` 的 PG 集成测试无法通过。

## What Changes

- 在 `src/data-storage/sync-engine/migrations/` 新增 `000-users.sql`，创建 `users` 表及索引，排在 `001-init.sql` 之前。
- 删除重复的 `src/ai-orchestrator/server/migrations/002-users.sql`，移除 orchestrator 启动时的手工迁移执行；`Writer.initialize()` 已按文件名扫描全部迁移。
- 更新 `scripts/seed-admin-user.ts` 从新的单一迁移路径执行 users DDL。
- 修复 `market-interface/data` 集成测试：改为扫描 sync-engine 迁移目录并按序执行所有 `.sql`，不再硬编码 `001-init.sql`（遵循 lesson-036）。
- 修复 `sync-engine/test/writer.test.ts` 中不存在的模块导入路径 `../src/sink/pg-writer`。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `data-storage--sync-engine--pg-writer`: `initialize()` 的迁移序列新增 `000-users.sql`，确保 `001-init.sql` 依赖的 `users` 表在全新数据库上已存在。

## Impact

- `src/data-storage/sync-engine/migrations/000-users.sql`（新增）
- `src/ai-orchestrator/server/migrations/002-users.sql`（删除）
- `src/ai-orchestrator/server/src/index.ts`（移除重复迁移执行）
- `scripts/seed-admin-user.ts`（迁移路径更新）
- `src/market-interface/data/test/data-store.integration.test.ts`（迁移扫描）
- `src/data-storage/sync-engine/test/writer.test.ts`（导入路径修复）
- 不涉及 API 变更，不影响已有数据库（所有 DDL 幂等）。
