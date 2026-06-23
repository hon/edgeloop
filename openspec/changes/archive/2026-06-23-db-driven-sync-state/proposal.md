## Why

同步引擎当前使用 `sync.state.json` 文件作为增量同步的唯一真相源。当 PG 容器被重建、同步中途中断、或个别标的同步失败后，state 文件与 PG 实际数据发生漂移，导致：

1. **PG 重置后增量同步失效** — state 仍记录旧时间戳，增量只拉最近几条 K 线，大量历史数据永久丢失
2. **中断恢复不可靠** — 中断前已处理的 symbol 更新了 state，中断后未处理的永远跳过
3. **个别失败变永久跳过** — 某标的某周期 API 临时故障写入了错误 state，后续增量永远跨过该缺口
4. **管理后台显示失真** — admin 页面从 state 计算行数，而非 PG 实际行数

当前 OKX 1D 数据正是这个 Bug 的受害案例：state 记录每个标的已同步到 2026-06-12，但 PG 中仅 BTC/ETH 有完整数据，其余 386 个标的仅有 4 根日线。

## What Changes

将增量同步的真相源从 `sync.state.json` 文件迁移到 PG 数据库本身：

1. **新增 `DbWriter.getMaxTimestamp(exchange, symbol, interval)`** — 从 PG 直接查询每个标的每个周期的最大时间戳
2. **`SyncManager.syncSymbol` 改为从 DB 获取 `lastTs`** — 替换 `state.getLastTimestamp()` 为 `db.getMaxTimestamp()`
3. **全量同步模式保持不变** — 仍重置 state + 忽略已有数据

这样增量同步始终以 PG 实际数据为准：新标的自动全量回填，中断恢复从断点继续，PG 重置后自动重新全量。

## Capabilities

### Modified Capabilities
- `data-storage--sync-engine--db-driven-sync`: 增量同步的起始时间戳来源从状态文件改为数据库查询（`DbWriter.getMaxTimestamp`）

## Impact

| 文件 | 变更类型 |
|------|---------|
| `src/data-storage/sync-engine/src/sink/types.ts` | `DbWriter` 接口新增 `getMaxTimestamp` 方法 |
| `src/data-storage/sync-engine/src/sink/pg-writer.ts` | 实现 `getMaxTimestamp`（查询 `kline_crypto` 和 `kline_a` 表） |
| `src/data-storage/sync-engine/src/sync-manager.ts` | `syncSymbol` 中 `getLastTimestamp` → `db.getMaxTimestamp` |
