## Why

当前策略系统仅在内存中通过 `registerStrategy()` 注册，缺乏持久化存储。策略元信息（名称、描述、参数配置、标的等）在服务重启后丢失，无法集中管理策略列表，也无法支持管理后台展示和配置。需要一张 `strategies` 表来持久化策略元数据，为后续策略管理功能（CRUD、列表、启停）提供数据基础。

## What Changes

- 在 DuckDB `SCHEMA_SQL` 和 PG `001-init.sql` 中新增 `strategies` 表定义
- 在 `schema.ts` 中新增 `STRATEGIES_COLUMNS` 常量
- 新增 `StrategyRow` TypeScript 行类型接口
- 更新 `schema.test.ts` 中的表数列数校验

## Capabilities

### New Capabilities
- `strategy-metadata`: 策略元信息的持久化存储，支持 strategy_id、名称、描述、市场类型、标的列表、必要标的数、配置、状态和时间戳

### Modified Capabilities

（无）

## Impact

- `src/data-storage/sync-engine/src/sink/schema.ts` — 新增列常量 + 建表 SQL + 行类型
- `src/data-storage/sync-engine/migrations/001-init.sql` — 新增 PG 建表语句
- `src/data-storage/sync-engine/test/schema.test.ts` — 更新表数列数预期
