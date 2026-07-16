## Context

ADR-005 已锁定交易数据归档的表结构（trade_fills / trade_orders / trade_position_snapshots），且 lesson-035 明确约束：归档表必须通过 `instrument_id UUID FK → instruments(id)` 引用统一真相源表，**禁止**冗余存储 OKX 原生 instId + exchange。

当前迁移机制有两处硬编码单文件的问题：
1. `package.json` 的 `db:migrate` 仅 `< src/.../migrations/001-init.sql`
2. `Writer.initialize()`（`src/data-storage/sync-engine/src/sink/writer.ts:134`）仅读取 `001-init.sql` 并执行

结果是 `002-instruments.sql` 从未被这两个入口自动执行（其文件存在于磁盘，但落库依赖临时/手动途径）。新建 `003-add-trade-archive.sql` 必须在 002 之后执行（FK 依赖），因此迁移机制必须先修复为顺序扫描。

## Goals / Non-Goals

**Goals:**
- 提供幂等、可重跑、按序执行的迁移机制（覆盖 001/002/003 及未来文件）
- 三张归档表结构严格对齐 ADR-005 + lesson-035

**Non-Goals:**
- 不实现 Phase 2 的同步写入逻辑（本变更仅建表 + 迁移机制）
- 不新增 TimescaleDB Hypertable（归档表为普通表，复盘查询走 B-tree 索引，无需时序分区）
- 不修改 `instruments` 表结构（沿用 002）

## Decisions

### 决策 1：迁移机制改为「扫描目录按文件名排序执行」

**理由**：最懒且根治缺陷。硬编码单文件是反模式（002 因此失联）。改为 `fs.readdirSync(migrationsDir).filter(/\.sql$/).sort()` 后逐个 `sql.unsafe()`，`Writer.initialize()` 与 `db:migrate` 共用同一顺序语义。未来新增 `004-*.sql` 自动包含，零维护。

**替代方案**：
- 为 003 单独加一个 hardcode 路径 → 与 001 当前反模式相同，且 002 仍失联，否决。
- 引入 node-pg-migrate 等迁移框架 → 过度工程（ponytail：YAGNI），否决。

### 决策 2：DDL 采用 ADR-005 方案 + lesson-035 FK

三张表均以 `instrument_id UUID NOT NULL REFERENCES instruments(id)` 引用真相源；唯一约束 `(instrument_id, trade_id)` / `(instrument_id, order_id)`；全部 `CREATE TABLE IF NOT EXISTS`。所有 `VARCHAR` 枚举列（side / pos_side / order_type / state / category）沿用 ADR-005 字符串值，**不**加 CHECK（保持跨平台 adapter 写入灵活，差异字段走 `raw_json`）。

### 决策 3：Writer.initialize() 路径解析保留双回退

沿用现有 `moduleDir` 与 `process.cwd()` 双回退逻辑，但回退目标从单文件改为目录扫描，保证 tsup 编译产物与 tsx 源码两种运行方式都能定位 `migrations/`。

## Risks / Trade-offs

- [Risk] 顺序扫描依赖文件名排序约定（`001-`/`002-`/`003-`）→ Mitigation：显式 `sort()`，文件命名遵循 `NNN-` 前缀，已在 README/规范中约定。
- [Risk] `db:reset` 后首次 `db:migrate` 一次性执行全部 001/002/003，若某表 DDL 有语法错误会中断后续 → Mitigation：DDL 全部幂等 IF NOT EXISTS；单条失败可重跑，不影响已建表。
- [Risk] `Writer.initialize()` 在每次启动都重跑全部迁移，含大表 001 → Mitigation：全部 IF NOT EXISTS，重跑成本极低（仅元数据检查）。

## Migration Plan

1. 修改 `package.json` 的 `db:migrate` 脚本为顺序扫描执行
2. 修改 `Writer.initialize()` 为顺序扫描执行
3. 新增 `003-add-trade-archive.sql`
4. 本地验证：`pnpm db:migrate` 后 `psql` 检查 `trade_fills` / `trade_orders` / `trade_position_snapshots` 三表存在且 `instrument_id` 外键指向 `instruments(id)`

回滚：删除 `003-add-trade-archive.sql` 并回退脚本/initialize 改动即可（DDL 未写入数据）。
