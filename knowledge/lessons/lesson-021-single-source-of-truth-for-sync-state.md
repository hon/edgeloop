---
topic: "single-source-of-truth-sync-state"
gotcha: "JSON state 文件与持久化层（DB）并行作为'进度真相源'会自然漂移——状态决策应从 DB 派生，JSON 只作展示缓存"
related_skills: ["arch-guardian", "error-handling-guide"]
domain: "data-pipeline"
lesson_number: 21
created: 2026-06-23
updated: 2026-06-23
---

# 增量同步的进度真相源应从持久化层派生

## 上下文

项目同步引擎的历史架构采用"双真相源"模式：

1. `sync.state.json` 文件记录每个 `(exchange, symbol, interval)` 的最后同步时间戳，作为**进度决策输入**——增量模式下读取 `state.getLastTimestamp()` 决定 `from` 时间戳
2. PG 作为**事后写入目标**——数据写入后不影响后续决策

两个真相源之间无事务性绑定：state 文件的更新与 DB 行插入在不同代码路径、不同时间点发生。在 2026-06-22 复盘 OKX 1D 数据时发现：state 记录每个标的已同步到 2026-06-12，但 PG 中仅 BTC/ETH 有完整数据，其余 386 个标的仅有 4 根日线。

## 问题/现象

增量同步"正常运行"但 PG 中大部分标的数据缺失。表面症状：

- 管理后台显示进度持续推进（state 文件时间戳正常更新）
- 但 PG 中对应标的的实际行数远少于预期
- 没有报错，没有异常退出
- 部分标的（被跳过、未同步的）数据永久缺失

具体受害案例（OKX 1D，2026-06-12 复盘）：

| 指标 | state 文件记录 | PG 实际数据 |
|------|---------------|------------|
| BTC-USDT 同步到 | 2026-06-12 | 2026-06-12（完整）|
| 其余 386 个标的同步到 | 2026-06-12 | 2026-06-11 之前（仅 4 根日线）|

state 推进与 PG 实际写入不一致，导致后续增量同步"以为"这些标的已完整，实际只拉了最近 4 根 K 线。

## 根因分析

### 双真相源的漂移路径

四个根因叠加产生漂移：

1. **PG 容器被重建** — `docker compose down -v` 清空数据卷后，重启时 state 文件未同步删除，仍记录旧时间戳。增量从旧时间戳开始，跳过"已同步"的所有历史数据。
2. **同步中途中断** — 中断前已处理的 symbol 在 `updateSession` 中写入了新时间戳，但中断后未处理的 symbol 仍保留旧时间戳。重启后只会增量未完成的 symbol。
3. **个别失败变永久跳过** — 某标的某周期 API 临时故障，错误处理将 state 标记为已同步（或更新为错误时间戳），后续增量永远跨过该缺口。
4. **管理后台显示失真** — admin 页面从 state 文件计算行数，而非 PG 实际 `COUNT(*)`，导致运维误判同步健康度。

### 根本结构性问题

state 文件与 DB 在"记录同一事实"（已同步到的最大时间戳），但缺乏事务性保证：

```
SyncManager.runSymbol(exchange, symbol, interval):
  1. state.getLastTimestamp()  → lastTs   ← 决策输入
  2. adapter.fetchKlines(lastTs + 1)        ← 拉取数据
  3. db.insertCrypto(rows)                 ← 写入 PG
  4. state.updateSession(lastTs_new)       ← 更新 state
```

任何步骤 3 失败但步骤 4 成功（罕见），或步骤 4 失败但步骤 3 成功（更常见——状态先于数据更新）——状态与实际数据就会漂移。**没有原子性约束**让两者保持一致。

更根本的：**state 文件是派生的**（它只是 DB 已有数据的缓存索引），但被当作"源"使用，必然产生循环——DB 是真相还是 state 是真相？架构上没有明确。

### 修复模式：DB 驱动 + state 仅作展示缓存

```ts
// 修复前：state 作为决策输入
const lastTs = this.state.getLastTimestamp(exchange, symbol, interval)
const newRows = await adapter.fetchKlines(symbol, interval, lastTs + 1)
await db.insertCrypto(newRows)
this.state.updateSession(exchange, symbol, interval, ...)

// 修复后：DB 作为决策输入，state 仅作展示
const lastTs = full
  ? 0
  : (await this.db.getMaxTimestamp(exchange, symbol, interval) ?? 0)
const newRows = await adapter.fetchKlines(symbol, interval, lastTs + 1)
await db.insertCrypto(newRows)
this.state.updateSession(...)  // 仅用于管理后台统计
```

关键决策：
- `DbWriter.getMaxTimestamp()` 直接 SQL `SELECT MAX(timestamp_start) FROM kline_...`
- 增量决策点从 DB 派生，state 文件**不参与进度决策**
- state 文件**继续写入**——但仅作为管理后台展示缓存（行数、最后同步时间显示）
- 后续可单独将管理后台改为查 PG 实时统计，进一步消除 state 依赖

## 结论/方案

### 通用原则

1. **进度/状态决策点必须从持久化层（DB）派生**——DB 是事实的唯一持有者，state 文件、缓存、内存变量都应视为派生
2. **JSON 配置文件、内存状态变量**只适合做"展示缓存"或"决策输入的临时副本"——不应作为决策点
3. **派生数据与源数据之间的不一致**是必然——架构上必须接受"派生数据可能过期"，并保证关键决策不依赖过期数据
4. **管理后台/监控指标的真相源**应与决策真相源保持一致——两者都用 DB 才不会出现"看板上显示正常但实际数据缺失"的诡异现象

### 修复原则

1. **`DbWriter` 接口扩展** `getMaxTimestamp(exchange, symbol, interval): Promise<number | null>`——从 PG 直接查 `MAX(timestamp_start)`
2. **`SyncManager.syncSymbol` 改用** `await this.db.getMaxTimestamp(...)`——替换 `state.getLastTimestamp(...)`
3. **state 文件保留写入**——但仅用于管理后台统计，不影响增量决策
4. **PG 重置行为**自然修复——`docker compose down -v` 后 `getMaxTimestamp` 返回 `null`，`?? 0` 后 `from = 0`，自动全量回填
5. **中断恢复行为**自然修复——未处理的 symbol 仍是 PG 最新时间戳，重启后正确从断点继续

### 漂移检测启发

当同步引擎出现以下症状时，应怀疑"双真相源漂移"：

| 症状 | 典型表现 |
|------|---------|
| state 推进但 PG 缺数据 | 管理后台显示进度正常，但 SQL `COUNT(*)` 远小于预期 |
| 部分标的永久跳过 | 增量模式下某些标的永不更新，但日志无报错 |
| PG 重置后增量失效 | 重启后所有标的"已同步"到旧时间戳 |
| API 临时故障掩盖为成功 | 错误处理写入了错误 state，后续永远跳过该缺口 |

### 关键代码文件

- `src/data-storage/sync-engine/src/sink/types.ts` — `DbWriter` 接口新增 `getMaxTimestamp`
- `src/data-storage/sync-engine/src/sink/pg-writer.ts` — 实现 `getMaxTimestamp`（查 `kline_crypto` / `kline_a`）
- `src/data-storage/sync-engine/src/sync-manager.ts` — `syncSymbol` 改用 `db.getMaxTimestamp`

## 相关参考

- [BUG-006：状态真相源与持久化层分离导致漂移](../bugs/pattern-index.md#bug-006状态真相源与持久化层分离导致漂移)
- [lesson-019：数据流静默中断](./lesson-019-silent-data-flow-block.md) — 同类"无报错无结果"问题家族
- [lesson-020：架构分层边界违规的检测与修复模式](./lesson-020-arch-boundary-violation-fix.md) — 架构边界治理
- [data-storage--sync-engine--db-driven-sync spec](../../openspec/changes/archive/2026-06-23-db-driven-sync-state/specs/data-storage--sync-engine--db-driven-sync/spec.md)
- [PostgreSQL + TimescaleDB 迁移设计](../../openspec/specs/global/postgresql-timescaledb-migration.md)
