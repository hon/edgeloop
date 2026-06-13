## 上下文

当前 `DuckDBWriter.initialize()` 使用 `CREATE TABLE IF NOT EXISTS` 建表，该语句只在表完全不存在时执行。对于已存在的表，代码中的结构变更（新增列、约束修改）不会自动生效。

实际 `kline.db` 的分析结果：
- `kline_a`: `data_source` 列存在但列位置在末尾（cid:14），默认值 `'PYTDX'`，**无 UNIQUE 约束**
- `adjust_factor_a`: **缺少 `data_source` 列**，只有 3 列
- `stock_info`: **缺少 `data_source` 列**，只有 7 列

## 目标 / 非目标

**目标：**
- 新增数据库迁移检测机制，在 `initialize()` 中自动检查已有表结构是否与 `schema.ts` 一致
- 对不一致的表执行增量 DDL（`ALTER TABLE`），无需重建表或丢失数据
- `kline_a`、`adjust_factor_a`、`stock_info` 的结构与 `schema.ts` 完全对齐
- `LocalDataStore.queryAKline()` 在未指定 `dataSource` 时不返回重复数据

**非目标：**
- 不重构 `schema.ts` 定义本身（它是权威来源）
- 不涉及加密货币表（`kline_crypto` 结构已正确）
- 不做完整数据库版本迁移框架（如 Flyway），只做针对性的增量修正
- 不修复已有数据的 `data_source` 值（已存在的行保留原值）

## 决策

### 决策 1：迁移方式 — 代码内自检 + 增量 ALTER，而非独立迁移脚本

**选择**：在 `DuckDBWriter.initialize()` 末尾追加迁移检测逻辑，通过 `PRAGMA table_info` 和 `PRAGMA index_list` 检查实际表结构，与 `schema.ts` 定义的期望结构对比，生成缺失列的 `ALTER TABLE ADD COLUMN` 和缺失约束的 `ALTER TABLE ADD ...`。

**理由**：
- 无需额外 CLI 命令或迁移工具依赖
- 每次 `initialize()` 执行，保持幂等性
- DuckDB 不支持 Drop column，用 ALTER 是最安全的方式
- 与现有"`schema.ts` 是唯一权威来源"的设计哲学一致

**备选方案**：
- 独立 SQL 迁移脚本 → 维护成本高，容易与 schema.ts 不同步
- 重建整个表 → 丢失已有数据（1840 万行）

### 决策 2：UNIQUE 约束处理方式

**选择**：DuckDB 不支持 `ALTER TABLE ADD CONSTRAINT UNIQUE`。将通过以下方式处理：
1. 优先使用 `CREATE UNIQUE INDEX IF NOT EXISTS` 替代 UNIQUE 约束，因为 DuckDB 中 UNIQUE INDEX 和 UNIQUE 约束在 `INSERT OR IGNORE` 行为上等效
2. 为 `kline_a` 创建唯一索引 `uk_kline_a_ds`：`(instrument_id, "interval", date_closed, adjust_flag, data_source)`
3. 为 `adjust_factor_a` 创建唯一索引 `uk_adj_factor_a_ds`：`(instrument_id, date, data_source)`

**理由**：DuckDB 的 `PRAGMA index_list` 无法区分 UNIQUE INDEX 和 UNIQUE CONSTRAINT，但两者都参与 `INSERT OR IGNORE` 的去重判定。既然行为等价，使用 `CREATE UNIQUE INDEX IF NOT EXISTS` 既安全又幂等。

### 决策 3：`stock_info` 的复合主键

**选择**：`stock_info` 的 `PRIMARY KEY (instrument_id, data_source)` 在已有数据的情况下无法通过 ALTER 添加（表中已有重复的 `instrument_id`）。将通过以下方式处理：
1. 添加 `data_source` 列
2. 为已有行设置默认值为 `'PYTDX'`
3. 删除现有主键（DuckDB 不支持 `DROP PRIMARY KEY`，需重建表）
4. 由于重建表复杂且有数据丢失风险，改用 **先创建唯一索引 `uk_stock_info_ds`**，后续在需要时再用迁移脚本重建表

**注意**：DuckDB 不支持 `ALTER TABLE DROP PRIMARY KEY` 或 `ALTER TABLE ADD PRIMARY KEY`。对于 `stock_info`，妥协方案是使用唯一索引代替复合主键。主键的缺乏在 DuckDB 中影响有限——该表主要用于查询而非外键引用。

### 决策 4：`queryAKline` 默认行为

**选择**：当 `dataSource` 参数未传入时，改为默认使用首个可用的 `data_source` 而非不过滤。但此行为需要调用方明确语义，存在破坏现有调用的风险。因此改为：

- 在 `LocalDataStore.query()` 中，将 `options.dataSource` 的默认值设为从 `exchange`（前缀）推导的值（例如 `PYTDX:` → `'PYTDX'`）
- `QueryOptions.dataSource` 从可选改为默认推导，而非完全必填
- 调用方不传时，默认行为是"只查自己前缀对应的数据源"，而非"查所有源"

## 风险与权衡

| 风险 | 缓解措施 |
|------|---------|
| DuckDB 版本差异导致 ALTER TABLE 行为不同 | 当前使用 duckdb@1.4.4，ALTER TABLE ADD COLUMN 语法在各版本间稳定 |
| 已有重复数据导致 UNIQUE INDEX 创建失败 | 创建前先执行数据去重（DELETE 重复行，保留最新一条） |
| 迁移逻辑出错使数据库损坏 | 迁移前先用 `PRAGMA table_info` 做只读检测，有冲突时打印警告而非自动修改，由用户确认 |
| `stock_info` 缺少复合主键影响唯一性保证 | 唯一索引提供等价的行为保证，仅元数据上不是 PK |

## 迁移计划

1. 在 `db-writer.ts` 中新增 `migrateSchema()` 私有方法
2. `initialize()` 末尾调用 `migrateSchema()`
3. 每步 DDL 执行前先做存在性检测（`PRAGMA`），确保幂等
4. 迁移日志输出到 stdout，便于排查
5. 无需回滚（所有操作是增量的、幂等的）

## 开放问题

- `stock_info` 表中是否已存在重复 `instrument_id` 数据？需要在迁移前做一次探查
