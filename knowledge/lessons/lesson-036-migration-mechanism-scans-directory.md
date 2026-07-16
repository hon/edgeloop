# 经验：迁移执行机制应扫描目录而非硬编码单文件

- topic: `migration-mechanism-scans-directory`
- domain: `data-pipeline`
- related: lesson-035（归档表 FK 引用统一真相源）、lesson-021（持久化层单一真相源）、lesson-017（PG 迁移实施陷阱）

## 上下文

`src/data-storage/sync-engine` 的迁移执行机制原本在**两处**硬编码只执行 `migrations/001-init.sql`：

- `package.json` 的 `db:migrate` 脚本：`< src/.../migrations/001-init.sql`
- `Writer.initialize()`（`src/data-storage/sync-engine/src/sink/writer.ts`）：硬编码读取 `001-init.sql` 并执行

而项目早已存在 `002-instruments.sql`（`instruments` 标的真相源表，被 `pretrade.ts` 等引用）。由于执行机制只跑 001，**002 从未被自动执行**——一旦 `db:reset` 清空数据卷，`instruments` 表就会丢失，导致任何依赖其外键的表（如本次 ADR-005 的 `trade_fills` / `trade_orders`）建表失败。

## 问题

「迁移执行机制硬编码单文件路径」是一个常见反模式：

- 新增迁移文件（002、003…）不会自动生效，除非回到两处硬编码点手动追加路径
- 顺序依赖靠人的记忆维护，易遗漏（002 因此失联）
- 与「单文件包含所有 DDL」不同，本项目按 `NNN-` 前缀拆成多文件，但执行端没跟上

## 根因

迁移执行端设计时假设「只有一个初始 SQL 文件」，没有为「按序执行多个迁移文件」建模。这是一个**基础设施层缺陷**（迁移执行机制），与 DDL 内容设计（lesson-035 的 FK 引用问题）是**两个独立层面**的陷阱——两者都被「instruments 表丢失」这一个现象暴露，但根因不同。

## 解决方案

将迁移执行机制从「硬编码单文件」改为「扫描目录按序执行」：

- `db:migrate` 脚本：

  ```bash
  "db:migrate": "bash -c 'set -e; shopt -s nullglob; for f in src/data-storage/sync-engine/migrations/*.sql; do docker compose exec -T postgres psql -U ta -d edgeloop -v ON_ERROR_STOP=1 < \"$f\" || exit 1; done'"
  ```

- `Writer.initialize()`：

  ```ts
  const files = fs.readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort() // ponytail: 依赖 NNN- 零填充命名约定
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8')
    await this.sql.unsafe(sql)
  }
  ```

这样 001/002/003 及未来迁移自动按文件名顺序生效，零维护。

## 可迁移的通用原则（ponytail）

**任何「按顺序执行多个文件」的机制（迁移、种子数据、批量 ETL、CI 步骤），不要硬编码文件清单或单文件路径。改为扫描目录 + 约定文件名排序（`NNN-` 零填充前缀）。** 文件名排序约定（而非代码里的数组）是顺序的唯一真相源，新增文件即自动纳入，不会因「忘了改执行端」而失联。

排序天花板：`sort()` 默认字典序，对 `NNN-` 零填充前缀（最大 3 位即 999）正确；若迁移数 ≥ 1000，需改用 `localeCompare({ numeric: true })`——但那会掩盖命名违规，优先级低于「守住命名约定」。

## 关联

- `src/data-storage/sync-engine/src/sink/writer.ts` — `initialize()` 目录扫描实现
- `package.json` — `db:migrate` 脚本
- `openspec/specs/data-storage--sync-engine--pg-writer/spec.md` — PgWriter 初始化需求（已同步为目录扫描）
- `openspec/changes/trade-archive-phase1-db/` — 本变更
- `knowledge/decisions/ADR-005-local-trade-data-archive.md`
