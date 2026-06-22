# data-storage--sync-engine--db-writer-interface

## Purpose
DbWriter 是写入端的统一接口契约，定义 7 张表的写入方法、初始化和关闭方法。SyncManager 通过此接口解耦具体存储实现，支持 PgWriter 和 DuckDBWriter 双实现。
## Requirements
### Requirement: DbWriter 接口定义
系统 SHALL 定义 `DbWriter` 接口，包含 7 张表的写入方法、初始化方法和关闭方法。

#### Scenario: 接口方法签名
- **WHEN** 开发者查看 DbWriter 接口
- **THEN** 接口包含 `initialize()`、`insertCrypto()`、`insertAStock()`、`insertAdjustFactor()`、`insertStockInfo()`、`insertPytdxFinancial()`、`insertPytdxXdxr()`、`insertPytdxCategory()`、`close()` 方法

### Requirement: DuckDBWriter 实现 DbWriter 接口
`DuckDBWriter` SHALL 实现 `DbWriter` 接口，保持现有写入行为不变。

#### Scenario: DuckDBWriter 与现有行为一致
- **WHEN** DuckDBWriter 通过 DbWriter 接口调用写入方法
- **THEN** 写入行为与 Phase 0 之前的直接调用完全一致

### Requirement: DB_KIND 环境变量路由
系统 SHALL 通过 `DB_KIND` 环境变量选择写入端：`postgresql` 使用 PgWriter，其他值（或未设置）使用 DuckDBWriter。

#### Scenario: DB_KIND=postgresql 时选择 PgWriter
- **WHEN** 环境变量 `DB_KIND=postgresql`
- **THEN** SyncManager 使用 PgWriter 实例

#### Scenario: DB_KIND 未设置时默认 DuckDB
- **WHEN** 环境变量未设置 `DB_KIND`
- **THEN** SyncManager 使用 DuckDBWriter 实例

### Requirement: SyncManager 构造函数注入 DbWriter
`SyncManager` 构造函数 SHALL 接受 `DbWriter` 参数而非内部创建 writer。

#### Scenario: 注入 PgWriter
- **WHEN** `new SyncManager(pgWriter, adapters, config)` 
- **THEN** SyncManager 使用注入的 writer 执行数据写入

