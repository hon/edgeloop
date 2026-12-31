# data-storage--market-exchange Specification

## Purpose
规定交易所（`exchanges`）、交易时段（`market_sessions`）与交易日历（`market_calendar`）三张元信息表的列结构，以及它们在 `SCHEMA_SQL` 与 `001-init.sql` 中的建表方式。建表于 change `add-exchange-market-tables`（2026-07-05 归档，实现提交 `90d79bc`），本次只建表不写数据、不加现有表 FK。
## Requirements
### Requirement: exchanges 表

系统 SHALL 提供 `exchanges` 表存储交易所/交易商的元信息。

| 列名 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `exchange_id` | `VARCHAR(32)` | `PRIMARY KEY` | 交易所标识，如 `'okx'`、`'sse'`、`'szse'` |
| `name` | `VARCHAR(128)` | `NOT NULL` | 交易所全称，如 `'OKX 交易所'`、`'上海证券交易所'` |
| `market_type` | `VARCHAR(16)` | `NOT NULL`, `CHECK (market_type IN ('crypto','stock','forex','futures'))` | 市场类型 |
| `status` | `VARCHAR(16)` | `DEFAULT 'active'`, `CHECK (status IN ('active','inactive','maintenance'))` | 运行状态 |
| `timezone` | `VARCHAR(64)` | `NOT NULL DEFAULT 'UTC'` | 本地时区，如 `'Asia/Shanghai'` |
| `maker_fee` | `DECIMAL(6,4)` | `DEFAULT 0` | 挂单费率（%） |
| `taker_fee` | `DECIMAL(6,4)` | `DEFAULT 0` | 吃单费率（%） |
| `metadata` | `JSONB` | `DEFAULT '{}'` | 扩展属性（API 端点、限流参数等） |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT now()` | 记录创建时间 |

#### Scenario: 建表幂等

- **WHEN** 执行 `CREATE TABLE IF NOT EXISTS exchanges`
- **THEN** 表已存在时不会报错，新创建时包含所有列定义

#### Scenario: market_type 约束

- **WHEN** 插入 `market_type = 'equity'`
- **THEN** 违反 CHECK 约束，插入失败

#### Scenario: 允许无 metadata 初始化

- **WHEN** 插入一条只有 `exchange_id`、`name`、`market_type` 和 `timezone` 的记录
- **THEN** `metadata` 默认 `'{}'`，`maker_fee` 和 `taker_fee` 默认 `0`

---

### Requirement: market_sessions 表

系统 SHALL 提供 `market_sessions` 表存储各交易所的交易时段配置。一个交易所可以有多个 session（如上下午盘、夜盘）。

| 列名 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `session_id` | `SERIAL` | `PRIMARY KEY` | 自增主键 |
| `exchange_id` | `VARCHAR(32)` | `NOT NULL REFERENCES exchanges(exchange_id)` | 所属交易所 |
| `session_type` | `VARCHAR(32)` | `NOT NULL`, `CHECK (session_type IN ('main','pre','after','night'))` | 时段类型 |
| `open_time` | `TIME` | `NOT NULL` | 开盘时间（本地时区） |
| `close_time` | `TIME` | `NOT NULL` | 收盘时间（本地时区） |
| `days_mask` | `VARCHAR(32)` | `NOT NULL DEFAULT 'MON-SUN'` | 适用星期，如 `'MON-FRI'` 表示周一到周五 |
| `UNIQUE (exchange_id, session_type)` | | | 同一交易所同类型时段唯一 |

#### Scenario: 建表幂等

- **WHEN** 执行 `CREATE TABLE IF NOT EXISTS market_sessions`
- **THEN** 表已存在时不会报错

#### Scenario: 外键约束

- **WHEN** 插入 `exchange_id = 'nonexistent'`
- **THEN** 违反 `REFERENCES exchanges` 约束，插入失败

#### Scenario: 唯一约束

- **WHEN** 对同一 `exchange_id` 插入两条 `session_type = 'main'`
- **THEN** 违反 `UNIQUE (exchange_id, session_type)`，第二条插入失败

#### Scenario: 一个交易所多个 session

- **WHEN** 向 `sse` 交易所分别插入 `main`（09:30-11:30, 13:00-15:00）和 `pre`（09:00-09:30）两条记录
- **THEN** 两条记录均插入成功，因 `session_type` 不同

---

### Requirement: market_calendar 表

系统 SHALL 提供 `market_calendar` 表存储交易日历（节假日信息）。主要用于有固定休市安排的市场（如 A 股），crypto 市场通常不需要。

| 列名 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `id` | `SERIAL` | `PRIMARY KEY` | 自增主键 |
| `market_type` | `VARCHAR(16)` | `NOT NULL` | 市场类型，与 exchanges.market_type 对齐 |
| `date` | `DATE` | `NOT NULL` | 日期 |
| `is_open` | `BOOLEAN` | `NOT NULL` | 是否开市 |
| `note` | `TEXT` |  | 备注，如节假日名称 |
| `UNIQUE (market_type, date)` | | | 同一市场同一天唯一 |

#### Scenario: 建表幂等

- **WHEN** 执行 `CREATE TABLE IF NOT EXISTS market_calendar`
- **THEN** 表已存在时不会报错

#### Scenario: 同一市场同一天唯一

- **WHEN** 对 `market_type='stock'`，`date='2026-01-01'` 插入两次
- **THEN** 违反 `UNIQUE (market_type, date)`，第二次插入失败

#### Scenario: crypto 市场不录入日历

- **WHEN** 查询 `market_calendar` 中 `market_type='crypto'` 的数据
- **THEN** 返回空集（crypto 7×24 交易，无休市安排）

---

### Requirement: schema.ts 同步

系统 SHALL 将三张新表的建表 SQL 和列名常量集成到 `SCHEMA_SQL` 中，与现有 7 张表共存。

#### Scenario: 解析列数正确

- **WHEN** 使用 `parseExpectedSchema` 解析 `SCHEMA_SQL`
- **THEN** 返回的表集合中包含 `exchanges`、`market_sessions`、`market_calendar`

#### Scenario: 列常量导出

- **WHEN** 导出模块的列常量（如 `EXCHANGES_COLUMNS`）
- **THEN** 常量数组包含该表所有列的 snake_case 名称

