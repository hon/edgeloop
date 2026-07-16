## 1. 迁移执行机制修复

- [x] 1.1 修改 `package.json` 的 `db:migrate` 脚本：从硬编码 `< 001-init.sql` 改为按文件名排序依次执行 `migrations/` 目录下所有 `.sql`（用 shell 循环 `for f in migrations/*.sql; do ... done` 或 `cat migrations/*.sql | psql`）
- [x] 1.2 修改 `Writer.initialize()`（`src/data-storage/sync-engine/src/sink/writer.ts`）：用 `fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort()` 扫描目录，逐项 `sql.unsafe()` 执行，保留现有 `moduleDir` / `process.cwd()` 双回退定位目录

## 2. 归档表 DDL

- [x] 2.1 新建 `src/data-storage/sync-engine/migrations/003-add-trade-archive.sql`：创建 `trade_fills`（UNIQUE(instrument_id, trade_id)）、`trade_orders`（UNIQUE(instrument_id, order_id)）、`trade_position_snapshots` 三表，`instrument_id UUID NOT NULL REFERENCES instruments(id)`，全部 `CREATE TABLE IF NOT EXISTS`，并按 ADR-005 + lesson-035 补全字段与索引

## 3. 验证

- [x] 3.1 运行 `pnpm db:migrate`，用 `psql` 校验三张归档表存在且 `instrument_id` FK 指向 `instruments(id)`
- [x] 3.2 校验 `instruments` 表在 `db:migrate` 后被创建（修复 002 失联），并验证重复执行 `003` 幂等无报错
