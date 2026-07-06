## 1. Schema 定义更新

- [ ] 1.1 `STRATEGIES_COLUMNS` 添加 `'user_id'`
- [ ] 1.2 `SCHEMA_SQL` 中 strategies 表增加 `user_id UUID NOT NULL REFERENCES users(id)` 列
- [ ] 1.3 `StrategyRow` 接口增加 `userId: string` 字段

## 2. 迁移 SQL 同步

- [ ] 2.1 `001-init.sql` 中 strategies 表增加 `user_id` 列

## 3. 测试更新

- [ ] 3.1 更新 `schema.test.ts` 中 strategies 相关断言（列数量 + 列名检查）
- [ ] 3.2 运行测试确认通过
