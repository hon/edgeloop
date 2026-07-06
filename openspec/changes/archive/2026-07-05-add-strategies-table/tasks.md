## 1. Schema 层：strategies 表定义

- [x] 1.1 在 `schema.ts` 中新增 `STRATEGIES_COLUMNS` 常量（10 个字段名）
- [x] 1.2 在 `schema.ts` 的 `SCHEMA_SQL` 中追加 `strategies` 建表语句
- [x] 1.3 在 `schema.ts` 中新增 `StrategyRow` 接口（camelCase 字段）

## 2. 迁移层：PG 建表

- [x] 2.1 在 `001-init.sql` 中追加 `strategies` 表（PG 方言，含 CHECK 约束）

## 3. 测试层：schema.test.ts 更新

- [x] 3.1 更新表数列数校验：总数从 10 → 11，`strategies` 列数 = 10

## 4. 验证

- [x] 4.1 运行 schema.test.ts 确认测试通过
