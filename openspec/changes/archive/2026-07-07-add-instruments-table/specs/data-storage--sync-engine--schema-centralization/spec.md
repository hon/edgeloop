# Schema 集中管理规范 — 增量变更

## ADDED Requirements

### Requirement: SCHEMA_SQL 包含 instruments 表

`SCHEMA_SQL` SHALL 包含 `instruments` 表的建表语句，`parseExpectedSchema` 的测试 SHALL 覆盖该表。

#### Scenario: SCHEMA_SQL 包含 instruments 建表

- **WHEN** 检查 `SCHEMA_SQL`
- **THEN** 它包含 `CREATE TABLE IF NOT EXISTS instruments`
