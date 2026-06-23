## Context

同步引擎当前架构：`SyncManager` → `SyncStateManager(sync.state.json)` → 决定 `from` 时间戳。PG 是事后写入，不作为决策输入。

新架构：`SyncManager` → `DbWriter.getMaxTimestamp()` → PG 直接查询 → 决定 `from`。PG 成为唯一真相源。

## Goals / Non-Goals

**Goals:**
- 增量同步的 `from` 时间戳从 DB 查询，而非 state 文件
- 全量同步行为不变（仍重置 state + 无视已有数据）
- 新标的（DB 无数据）自动全量回填（`lastTs === null → from = 0`）
- `sync.state.json` 保留写入路径，供管理后台展示统计信息

**Non-Goals:**
- 不修改管理后台的同步状态展示逻辑（仍读 state 文件，后续单独改）
- 不处理中间数据缺口检测（仅检测尾部缺失）
- 不移除 `SyncStateManager` 类

## Decisions

### Decision 1: 新增 `DbWriter.getMaxTimestamp` 方法

A 股和 crypto 分属不同表，查询逻辑由接口实现方（PgWriter）负责：

```ts
interface DbWriter {
  // 新增
  getMaxTimestamp(exchange: string, symbol: string, interval: string): Promise<number | null>
}
```

- crypto: `SELECT MAX(timestamp_start) FROM kline_crypto WHERE exchange=$1 AND symbol=$2 AND interval=$3`
- A 股: `SELECT MAX(date_closed_epoch) FROM kline_a WHERE instrument_id=$1 AND interval=$2 AND data_source=$3`
- 返回 `null` 表示该标的数据在 DB 中不存在

### Decision 2: `syncSymbol` 逻辑变更

```diff
- const lastTs = this.state.getLastTimestamp(exchange, symbol, interval)
+ const lastTs = await this.db.getMaxTimestamp(exchange, symbol, interval) ?? 0
```

全量同步分支不变（`full=true` 时仍重置 state 然后 `from=0`）。

### Decision 3: state 文件仍保留写入

`updateSession` 继续写 state 文件，用于：
- 管理后台展示同步统计
- 断点续传的 `hasCompletedIntervals` 检查

后续可单独将管理后台改为查 PG 实时统计。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| PG 查询频率增加（每 symbol 每 interval 一次 `MAX`） | 有 timestamp_start 索引，< 1ms/次；388×3=1164 次 ≈ 1秒 |
| A 股和 crypto 查询逻辑不同 | PgWriter 根据 exchange 路由到 kline_crypto 或 kline_a |
| 返回 null 表示无数据，但存在 timestamp_start=0 的边界 | 实际数据不会出现 timestamp_start=0（均为正数），`?? 0` 安全 |
