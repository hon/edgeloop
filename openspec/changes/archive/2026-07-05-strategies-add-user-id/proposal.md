## Why

策略需要关联所属用户，实现租户隔离（每个用户只看到自己的策略）。`strategies` 表当前缺少 `user_id` 字段，无法将策略与 `users` 表关联。

## What Changes

- `strategies` 表新增 `user_id UUID NOT NULL` 列，引用 `users(id)`
- `StrategyRow` 接口新增 `userId` 字段
- `STRATEGIES_COLUMNS` 常量新增 `user_id`
- `001-init.sql` 的 `CREATE TABLE strategies` 增加 `user_id` 列
- 测试文件同步更新列断言

## Capabilities

### New Capabilities

- `user-strategy-ownership`: 策略通过 `user_id` 关联到 `users` 表，支持按用户查询策略

### Modified Capabilities

- `data-storage--sync-engine--schema-centralization`: `STRATEGIES_COLUMNS` 和 `SCHEMA_SQL` 中 strategies 表部分新增 `user_id` 列

## Impact

| 文件 | 改动 |
|------|------|
| `src/data-storage/sync-engine/src/sink/schema.ts` | `STRATEGIES_COLUMNS` + `StrategyRow` + `SCHEMA_SQL` strategies 表 |
| `src/data-storage/sync-engine/migrations/001-init.sql` | `strategies` 表新增 `user_id` 列 |
| `src/data-storage/sync-engine/test/schema.test.ts` | 列数量断言 + UNIQUE 约束检查更新 |
