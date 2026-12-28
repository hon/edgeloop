

## Purpose

sync-engine 数据库迁移检测、自动增量迁移与数据源过滤。

## Requirements

### Requirement: 数据库迁移检测

系统 SHALL 在 `DuckDBWriter.initialize()` 执行完建表语句后，自动检测已有表结构与 `schema.ts` 定义是否一致。检测内容：
1. 通过 `PRAGMA table_info('<table_name>')` 获取实际列名和类型
2. 通过 `PRAGMA index_list('<table_name>')` 获取实际索引/约束
3. 将实际结构与 `schema.ts` 中 `CREATE TABLE` 语句定义的列清单和 UNIQUE 约束进行对比
4. 仅报告缺失项，不报多余项（允许数据库有额外列）

#### Scenario: 检测到缺失列
- **WHEN** 数据库中某表缺少 `schema.ts` 中定义的列
- **THEN** 打印 WARNING 日志，列出缺失列名和预期 DDL

#### Scenario: 检测到缺失约束
- **WHEN** 数据库中某表缺少 `schema.ts` 中定义的 UNIQUE 约束
- **THEN** 打印 WARNING 日志，列出缺失的约束定义

#### Scenario: 表结构完全匹配
- **WHEN** 所有表的列和约束都与 `schema.ts` 一致
- **THEN** 不输出任何迁移相关日志

---

### Requirement: 自动执行增量迁移

当检测到不一致时，系统 SHALL 自动执行 `ALTER TABLE` 来完成以下变更，无需人工干预：
1. 补充缺失的列（`ALTER TABLE ADD COLUMN`）
2. 补充缺失的唯一约束（`CREATE UNIQUE INDEX IF NOT EXISTS`）

#### Scenario: 给 kline_a 补充 UNIQUE 索引
- **WHEN** `kline_a` 表缺少 `(instrument_id, "interval", date_closed, adjust_flag, data_source)` 唯一约束
- **THEN** 系统执行 `CREATE UNIQUE INDEX IF NOT EXISTS uk_kline_a_ds ON kline_a(instrument_id, "interval", date_closed, adjust_flag, data_source)`

#### Scenario: 给 adjust_factor_a 补充 data_source 列
- **WHEN** `adjust_factor_a` 表缺少 `data_source` 列
- **THEN** 系统执行 `ALTER TABLE adjust_factor_a ADD COLUMN data_source VARCHAR NOT NULL DEFAULT 'TICKFLOW'`

#### Scenario: 给 adjust_factor_a 补充 UNIQUE 索引
- **WHEN** `adjust_factor_a` 表缺少 `(instrument_id, date, data_source)` 唯一约束
- **THEN** 系统执行 `CREATE UNIQUE INDEX IF NOT EXISTS uk_adjust_factor_a_ds ON adjust_factor_a(instrument_id, date, data_source)`

#### Scenario: 给 stock_info 补充 data_source 列
- **WHEN** `stock_info` 表缺少 `data_source` 列
- **THEN** 系统执行 `ALTER TABLE stock_info ADD COLUMN data_source VARCHAR NOT NULL DEFAULT 'TICKFLOW'`

#### Scenario: 给 stock_info 补充唯一索引
- **WHEN** `stock_info` 表缺 `(instrument_id, data_source)` 唯一约束
- **THEN** 系统执行 `CREATE UNIQUE INDEX IF NOT EXISTS uk_stock_info_ds ON stock_info(instrument_id, data_source)`

---

### Requirement: 幂等性与安全性

所有迁移操作 SHALL 是幂等的——重复执行不会产生错误或副作用。在 ALTER TABLE 和 CREATE INDEX 执行前必须做存在性检查。

#### Scenario: 幂等执行
- **WHEN** `initialize()` 被多次调用
- **THEN** 每次执行后数据库结构一致，无重复列或重复索引错误

#### Scenario: 已有重复数据时创建唯一索引
- **WHEN** `kline_a` 表存在违反新 UNIQUE 约束的重复行
- **THEN** 迁移 SHALL 先执行数据去重（保留每组 `(instrument_id, "interval", date_closed, adjust_flag, data_source)` 中 `fetched_at` 最新的一行，删除其余），再创建索引

---

### Requirement: LocalDataStore 默认按 data_source 过滤

`LocalDataStore.query()` SHALL 在查询 A 股数据时，从未显式指定 `dataSource` 的场景下，自动从 symbol 前缀推导 `data_source` 过滤条件。

具体规则：
- symbol 前缀 `TICKFLOW:` → 自动添加 `AND data_source = 'TICKFLOW'`
- symbol 前缀 `PYTDX:` → 自动添加 `AND data_source = 'PYTDX'`

#### Scenario: TICKFLOW 前缀默认过滤
- **WHEN** 调用 `store.query({ symbol: 'TICKFLOW:600519', ... })` 且未传 `dataSource`
- **THEN** 生成的 SQL 包含 `AND data_source = 'TICKFLOW'`

#### Scenario: PYTDX 前缀默认过滤
- **WHEN** 调用 `store.query({ symbol: 'PYTDX:000001', ... })` 且未传 `dataSource`
- **THEN** 生成的 SQL 包含 `AND data_source = 'PYTDX'`

#### Scenario: 显式传参覆盖默认值
- **WHEN** 调用 `store.query({ symbol: 'TICKFLOW:600519', dataSource: 'PYTDX', ... })`
- **THEN** SQL 按 `dataSource` 参数值 `'PYTDX'` 过滤，而非前缀推导值
