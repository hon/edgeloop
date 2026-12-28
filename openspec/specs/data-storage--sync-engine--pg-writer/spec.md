# data-storage--sync-engine--pg-writer

## Purpose
PgWriter 是 `DbWriter` 接口的 PostgreSQL + TimescaleDB 实现，提供 kline_crypto、kline_a、adjust_factor_a、stock_info 等 7 张表的批量写入能力，带连接重试和幂等写入保障。
## Requirements
### Requirement: PgWriter 批量写入 kline_crypto
PgWriter SHALL use postgres.js 批量插入语法写入 `kline_crypto` 表，使用 `INSERT ... ON CONFLICT DO NOTHING` 处理重复数据。

#### Scenario: 批量写入 1000 行
- **WHEN** `insertCrypto(rows)` 被调用，传入 1000 条 CryptoKlineRow
- **THEN** PG 中新增 1000 行数据
- **THEN** 重复写入同一批数据不产生额外行（幂等）

#### Scenario: 空数组写入
- **WHEN** `insertCrypto([])` 被调用
- **THEN** 不执行任何数据库操作，直接返回

### Requirement: PgWriter 覆盖全部 7 张表
PgWriter SHALL 为以下每张表实现对应的 insert 方法：`kline_crypto`、`kline_a`、`adjust_factor_a`、`stock_info`、`pytdx_financial`、`pytdx_xdxr`、`pytdx_category`。

#### Scenario: 每张表写入成功
- **WHEN** 对每张表调用对应的 insert 方法
- **THEN** 数据写入对应 PG 表
- **THEN** ON CONFLICT 子句覆盖对应表的 UNIQUE 约束

### Requirement: PgWriter 初始化时执行迁移
PgWriter SHALL 在 `initialize()` 中按文件名升序扫描 `src/data-storage/sync-engine/migrations/` 目录下所有 `.sql` 文件并依次执行（含 `000-users.sql` 的 `users` 表、`001-init.sql` 的 7 张表 + 5 个 Hypertable、`002-instruments.sql` 的 `instruments` 表、未来新增的 `003-*` 等），确保全部表结构与 TimescaleDB Hypertable 按依赖顺序自动生效。

#### Scenario: 首次初始化建表
- **WHEN** PG 中不存在 edgeloop 库的表
- **THEN** `initialize()` 后 `users` 表先于依赖它的 `strategies` 表创建，随后 7 张表、5 个 Hypertable、`instruments` 表及后续迁移表全部按序创建

#### Scenario: 重复初始化幂等
- **WHEN** 表已存在时再次调用 `initialize()`
- **THEN** 不报错（所有 DDL 均 IF NOT EXISTS，目录扫描幂等）

#### Scenario: 002 在 reset 后能被自动重建
- **WHEN** `db:reset` 清空数据卷后运行 `db:migrate` 或进程启动调用 `initialize()`
- **THEN** `instruments` 表（来自 002）被自动重建，后续依赖其外键的表（如 003 的 `trade_fills`）得以成功建表

#### Scenario: 全新数据库不因 users 外键失败
- **WHEN** 在空数据库上按序执行全部迁移
- **THEN** `000-users.sql` 创建 `users` 表，`001-init.sql` 的 `strategies.user_id REFERENCES users(id)` 建表成功，不出现 `relation "users" does not exist`

### Requirement: PgWriter 连接就绪检查
PgWriter SHALL 在 `initialize()` 中执行 `SELECT 1` 验证 PG 连接可用，失败时重试最多 5 次。

#### Scenario: PG 未就绪时重试
- **WHEN** PG 容器未启动
- **THEN** `initialize()` 等待并重试，5 次后抛出明确错误

### Requirement: PgWriter 资源释放
PgWriter SHALL 在 `close()` 中释放 postgres.js 连接。

#### Scenario: close 后不可写入
- **WHEN** `close()` 被调用
- **THEN** 后续 insert 调用应抛出连接已关闭错误

