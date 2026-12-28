## 1. schema.ts — 追加新表建表 SQL 和列常量导出

- [ ] 1.1 向 `SCHEMA_SQL` 追加 `exchanges`、`market_sessions`、`market_calendar` 三张表的建表语句
- [ ] 1.2 导出三张表的列名常量数组（`EXCHANGES_COLUMNS`、`MARKET_SESSIONS_COLUMNS`、`MARKET_CALENDAR_COLUMNS`）

## 2. 001-init.sql — 追加幂等建表 SQL

- [ ] 2.1 向 `001-init.sql` 追加三张表对应 PG 方言的 `CREATE TABLE IF NOT EXISTS`

## 3. schema.test.ts — 更新测试

- [ ] 3.1 更新 `schema.test.ts` 中的表数列数校验，覆盖新表
- [ ] 3.2 验证 `parseExpectedSchema` 能正确解析新表

## 4. 审查与归档

- [ ] 4.1 arch-guardian 架构守护检查
- [ ] 4.2 security-scanner 安全扫描
- [ ] 4.3 code-reviewer 代码审查
- [ ] 4.4 knowledge-curator 文档同步
- [ ] 4.5 /openspec-archive-change 归档
