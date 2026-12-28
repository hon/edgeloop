# Spec Delta

## MODIFIED Requirements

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
