## MODIFIED Requirements

### Requirement: 迁移执行按序扫描 migrations 目录

迁移执行机制 SHALL 按文件名升序扫描 `src/data-storage/sync-engine/migrations/` 目录下所有 `.sql` 文件并依次执行，而非硬编码单一文件。该机制 SHALL 同时应用于 `pnpm db:migrate` 脚本与 `Writer.initialize()`，保证 `001-init.sql`、`002-instruments.sql`、`003-add-trade-archive.sql` 及未来新增迁移按文件名顺序自动生效。

#### Scenario: db:migrate 依次执行全部迁移文件

- **WHEN** 运行 `pnpm db:migrate`
- **THEN** 按文件名升序执行 `migrations/` 下所有 `.sql`（001 → 002 → 003 → …），`instruments` 表与三张归档表均被创建

#### Scenario: Writer.initialize() 启动自动建表覆盖全部迁移

- **WHEN** 进程启动调用 `Writer.initialize()`
- **THEN** 扫描 `migrations/` 目录按序执行全部 `.sql`，`instruments` 表与归档表在首次运行即存在

#### Scenario: 002 在 reset 后能被自动重建

- **WHEN** `pnpm db:reset` 清空数据卷后运行 `pnpm db:migrate`
- **THEN** `instruments` 表（来自 002）被自动重建，`003` 因 FK 依赖 002 得以成功建表（不再出现 002 失联导致 003 FK 失败）
