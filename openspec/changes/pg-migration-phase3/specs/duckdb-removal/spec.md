## ADDED Requirements

### Requirement: DuckDB → PG 全量迁移
系统 SHALL 提供迁移脚本将 7 张表的数据从 DuckDB 完整迁移到 PG，使用 postgres.js 批量 INSERT ON CONFLICT DO NOTHING。

#### Scenario: 迁移后行数一致
- **WHEN** 迁移脚本执行完成
- **THEN** 每张表的 PG 行数 SHALL 等于 DuckDB 行数

### Requirement: 移除 DuckDB 依赖
系统 SHALL 从所有 package.json 中移除 `duckdb` 依赖，构建产物不包含 DuckDB 原生绑定。

#### Scenario: 构建无 DuckDB 引用
- **WHEN** `pnpm build` 执行
- **THEN** 编译产物 SHALL NOT 包含 `duckdb` 模块引用

### Requirement: 统一 PG 后端
系统 SHALL 移除 DB_KIND 路由逻辑，Scanner 和 SyncManager 直接使用 PG 后端。

#### Scenario: Scanner 启动使用 PgDataStore
- **WHEN** Scanner 服务启动
- **THEN** SHALL 创建 PgDataStore 实例（无需 DB_KIND 判断）

## MODIFIED Requirements

### Requirement: 移除 DB_KIND 路由
`DB_KIND` 环境变量 SHALL 不再被使用。所有数据访问统一走 PostgreSQL + TimescaleDB。

#### Scenario: 未设置 DB_KIND 时默认 PG
- **WHEN** Scanner/SyncManager 启动且未设置 DB_KIND
- **THEN** SHALL 直接使用 PgDataStore/PgWriter
