# Strategy Metadata — 策略元信息持久化

## ADDED Requirements

### Requirement: strategies 表定义

系统 SHALL 在 `schema.ts` 的 `SCHEMA_SQL` 中定义 `strategies` 表，包含以下列：

| 列名 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `strategy_id` | VARCHAR(128) | NOT NULL PRIMARY KEY | 策略业务标识，映射 `Strategy.id` |
| `name` | VARCHAR(256) | NOT NULL | 策略名称 |
| `description` | TEXT | | 策略描述 |
| `market_type` | VARCHAR(16) | NOT NULL CHECK (IN 'crypto', 'stock', 'forex', 'futures') | 市场类型 |
| `symbols` | JSONB | NOT NULL DEFAULT '[]' | 关联标的数组 |
| `required_symbols` | VARCHAR(8) | NOT NULL CHECK (IN 'single', 'multi') DEFAULT 'single' | 必要标的数量约束，映射 `Strategy.requiredSymbols` |
| `config` | JSONB | NOT NULL DEFAULT '{}' | 策略配置参数 |
| `status` | VARCHAR(16) | NOT NULL DEFAULT 'inactive' CHECK (IN 'active', 'inactive', 'draft') | 策略状态 |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | 创建时间 |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT now() | 更新时间 |

#### Scenario: DuckDB 建表语句包含 strategies

- **WHEN** `parseExpectedSchema(SCHEMA_SQL)` 解析建表 SQL
- **THEN** 结果中 SHALL 包含名为 `strategies` 的表定义
- **THEN** `strategies` 表的列集合 SHALL 包含上述所有列名

#### Scenario: PG 迁移文件包含 strategies

- **WHEN** 执行 `001-init.sql`
- **THEN** SHALL 创建 `strategies` 表，结构与 DuckDB 版本兼容

### Requirement: STRATEGIES_COLUMNS 常量

系统 SHALL 在 `schema.ts` 中导出 `STRATEGIES_COLUMNS` 常量，包含 `strategies` 表全部字段名（snake_case，与建表 SQL 一致）。

#### Scenario: STRATEGIES_COLUMNS 包含全部列名

- **WHEN** 读取 `STRATEGIES_COLUMNS`
- **THEN** 数组 SHALL 包含 `'strategy_id'`, `'name'`, `'description'`, `'market_type'`, `'symbols'`, `'required_symbols'`, `'config'`, `'status'`, `'created_at'`, `'updated_at'`

### Requirement: StrategyRow 行类型

系统 SHALL 在 `schema.ts` 中导出 `StrategyRow` 接口，对应 `strategies` 表的一行，字段使用 camelCase 命名。

#### Scenario: StrategyRow 字段完整

- **WHEN** 使用 `StrategyRow` 类型
- **THEN** 字段 SHALL 覆盖所有表列，使用 camelCase 命名（如 `strategyId`, `marketType`, `requiredSymbols`）

### Requirement: schema.test.ts 表数列数校验

系统 SHALL 更新 `schema.test.ts` 中的表数列数断言，包含 `strategies` 表。

#### Scenario: 表数列数包含 strategies

- **WHEN** 运行表结构校验测试
- **THEN** 总表数 SHALL 增加 1（从 10 变为 11）
- **THEN** `strategies` 表的列数 SHALL 为 10
