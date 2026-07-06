## Context

当前策略系统 (`strategy-signal/strategy-runner`) 通过 `registerStrategy()` 在内存中管理策略，无持久化层。策略元信息在服务重启后丢失，无法集中管理。

同期已完成的 `exchanges`/`market_sessions`/`market_calendar` 表已经建立了元数据管理的模式：在 `schema.ts` 中定义列常量 + 统一建表 SQL，在 `001-init.sql` 中维护 PG 镜像，在 `schema.test.ts` 中验证表结构一致性。

本次变更遵循同一模式，新增 `strategies` 表作为策略元数据的持久化层。

## Goals / Non-Goals

**Goals:**
- 新增 `strategies` 表，持久化策略元信息（ID、名称、描述、市场类型、标的、参数配置等）
- 与现有 schema 管理模式保持一致（列常量 + SCHEMA_SQL + PG 迁移 + 测试）
- 表结构与 `Strategy` 接口 (`types.ts`) 的字段映射清晰

**Non-Goals:**
- 不修改 Strategy Runner 核心代码（registry、lifecycle、types 等）
- 不基于数据库数据实现策略自动注册/反注册
- 不涉及管理后台 API 或 UI
- 不涉及外键约束（`market_type` 和 `symbols` 暂时保留为普通字段）

## Decisions

### 1. `strategy_id` 为 VARCHAR PK — 不设自增 ID

- `strategy_id` 直接映射到 `Strategy.id`（如 `"bollinger-reversal"`、`"grid-trading"`）
- 不创建自增 `id` 列，避免与业务标识的双重映射
- 应用层负责保证 `strategy_id` 的唯一性

### 2. `symbols` 用 JSONB 而非关联表

- 策略关联的标的是可变集合，JSONB 避免了预定义 schema 的复杂度
- 当前阶段无需对 `symbols` 做跨策略查询或 JOIN
- `ponytail: JSONB 数组, 实体化关联表在需要 cross-strategy 查询时再加`

### 3. `config` 用 JSONB 存储策略配置参数

- 不同策略的配置结构差异大（MA 周期、布林带参数、网格间距等），不适合固定列
- 沿用 `exchanges` 表中 `metadata` JSONB 的模式
- `ponytail: 无 schema 校验, 校验逻辑由策略自身在激活时处理`

### 4. `required_symbols` 为 VARCHAR，直接存 `'single'` 或 `'multi'`

- 映射 `Strategy.requiredSymbols` 的联合类型
- 用 CHECK 约束保证值合法
- 在 PG 中同样用 CHECK (`IN ('single', 'multi')`)

### 5. 不设外键约束

- `market_type` 是 VARCHAR，未来可能扩展为引用字典表，当前阶段不做
- 不引入外键是为了避免迁移依赖顺序问题
- `ponytail: CHECK 约束兜底, FK 在需要跨表引用时再加`

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| JSONB 列无 schema 校验，写入脏数据的风险 | 由策略管理 API 层做校验，数据库层不设约束 |
| DuckDB 的 JSONB 支持与 PG 的 JSONB 行为可能不完全一致 | 使用时只做基础读写，不做复杂 JSONB 查询 |
| 表与 `Strategy` 接口的映射需保持同步 | 字段命名直接对应，`strategy_id` = `Strategy.id`，`required_symbols` = `Strategy.requiredSymbols` |
