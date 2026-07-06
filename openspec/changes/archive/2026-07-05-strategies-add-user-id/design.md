## Context

`strategies` 表当前缺少用户归属信息。已有完整的用户系统（`users` 表，UUID PK，位于 `ai-orchestrator/server/migrations/002-users.sql`），策略需要通过 `user_id` 关联到用户。

## Goals / Non-Goals

**Goals:**
- `strategies` 表新增 `user_id` 列，类型为 `UUID`，引用 `users(id)`
- `StrategyRow` 接口等 TypeScript 类型同步更新
- 迁移兼容已有数据

**Non-Goals:**
- 不修改用户系统本身
- 不涉及策略 CRUD API 的修改（分离变更）

## Decisions

| 决策 | 选择 | 理由 |
|------|------|------|
| 列类型 | `UUID NOT NULL` | 与 `users` 表 `id UUID` 一致 |
| 外键约束 | `REFERENCES users(id)` | 数据库级引用完整性 |
| 默认值 | 不设默认值，`NOT NULL` | 每条策略必须归属一个用户 |
| NOT NULL 兼容 | 即已有策略无 user_id → 迁移需处理 | 当前开发阶段无生产数据，直接 ALTER TABLE ADD COLUMN 后 UPDATE 即可 |
| 列位置 | `strategy_id` 之后 | 逻辑归属字段紧跟主键 |

## Risks / Trade-offs

- **迁移顺序**：`strategies` 表在 `sync-engine/migrations/001-init.sql` 中创建，`users` 表在 `ai-orchestrator/server/migrations/002-users.sql` 中创建。两者可能在不同服务中初始化。解决方案：在 `SCHEMA_SQL` 中保留 `CREATE TABLE IF NOT EXISTS`（幂等），新增的 `ALTER TABLE` 迁移由 application 层触发
- **已有数据**：如果已有 strategies 行，`ADD COLUMN user_id UUID NOT NULL` 会失败。需要两步迁移：`ADD COLUMN` + `UPDATE` + `ALTER COLUMN SET NOT NULL`
