# Bug 根因模式库

> **目的**：按根因模式分类已知 Bug，让 AI 在排查时能识别同类问题。
>
> 最后更新: 2026-06-18

## 模式索引

| # | 模式 | 症状 | 根因 | 影响领域 |
|---|------|------|------|---------|
| 001 | [DuckDB 并发写入导致索引损坏](#bug-001duckdb-并发写入导致索引损坏) | `Invalid bitmask for FixedSizeAllocator`，数据库永久失效 | pause/resume 竞态导致两个 DuckDBWriter 同时打开同一 `.duckdb` 文件 | 数据管道 |
| 002 | [金融市场时间计算未考虑本地规则](#bug-002金融市场时间计算未考虑本地规则) | 有收盘时间的市场在收盘后多算"待同步"bar | 用 `Date.now()` 挂钟时间而非市场有效时间计算 | 编排与AI |

## 添加规则

当修复一个 Bug 后发现根因属于**可复现的模式**：

1. 在本文档的「模式索引」表中追加一行
2. 在下面按编号展开详细描述
3. 在 `knowledge/INDEX.md` 中对应领域的「已知陷阱」小节追加链接

## 模式详情

### BUG-001：DuckDB 并发写入导致索引损坏

- **症状**：`Invalid bitmask for FixedSizeAllocator` → `FATAL: database has been invalidated`。DuckDB 数据库文件永久失效，所有读写操作失败。
- **根因**：异步清理与锁检查的时序竞态。pause handler 返回 HTTP 200 时，旧 run-stream handler 的 `db.close()` 尚未执行，但 `acquireLock()` 仅检查 `state !== 'running'`（此时 state 已被 pause handler 改为 `'paused'`），导致新同步请求立即获取锁并创建新的 `DuckDBWriter` 打开同一文件。两个连接并发访问 `.duckdb` 文件，违反 DuckDB 的单写入者约束。
- **修复原则**：
  1. 资源清理状态（`cleaningUp`）应与业务状态（`state`）解耦，分别管理
  2. 任何异步 handler 在析构资源期间，锁检查必须同时考虑业务状态和资源状态
  3. 异常路径必须覆盖资源释放，避免清理标志永久卡住
  4. DuckDB 的打开/关闭操作必须有应用层互斥保护
- **关联修复**：`src/ai-orchestrator/server/src/routes/admin.ts` — 新增 `SyncSession.cleaningUp` 标志位
- **关联经验**：[lesson-012](../lessons/lesson-012-duckdb-concurrent-pause-resume.md)
- **影响领域**：[数据管道](../INDEX.md#领域数据管道-data-pipeline)

### BUG-002：金融市场时间计算未考虑本地规则

- **症状**：有固定收盘时间的市场（A 股）在收盘后，`estimatedMissingBars` 被大幅高估。例如 17:00 时 `5m` 周期多算 24 个 bar。
- **根因**：`aggregateIntervalStatus()` 用 `Date.now()` 作为"当前有效时间"锚点计算待同步 bar 数。对有收盘时间的市场，收盘后不再产生新 K 线，但 `Date.now()` 仍在前进，导致 `(Date.now() - lastTimestamp) / intervalMs` 产生额外的虚拟 bar。
- **修复原则**：
  1. 时间计算必须知道"时间对谁而言"——Crypto 用 `Date.now()`，A 股用 `min(Date.now(), 收盘时间)`
  2. 市场规则（收盘时间、交易日历）应通过配置注入，不应硬编码
  3. `Date.now()` 是挂钟时间，不是"有效交易时间"——尤其不能用于金融时间窗口计算
- **关联修复**：`src/ai-orchestrator/server/src/routes/admin.ts` — 新增 `getEffectiveNow()` 函数
- **关联经验**：[lesson-014](../lessons/lesson-014-market-aware-time.md)
- **影响领域**：[编排与AI](../INDEX.md#领域编排与-ai-orchestration)
