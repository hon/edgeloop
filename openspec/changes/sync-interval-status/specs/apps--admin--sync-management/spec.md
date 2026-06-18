# apps--admin--sync-management (delta)

## MODIFIED Requirements

### Requirement: GET /api/v1/admin/sync/status 响应格式

查询整体同步状态概览 SHALL 返回各数据源的同步摘要。

`ExchangeSyncSummary` SHALL 包含以下字段：
- `exchange`: 数据源名称
- `symbolCount`: 有同步记录的标的数量
- `intervalCount`: 该数据源覆盖的周期种类数
- `totalRows`: 该数据源累计写入的总行数
- `lastSyncTime`: 最近一次同步完成时间（ISO 8601），从未同步过为 null
- `lastDataTime`: 最近同步到的数据时间戳（Unix ms），从未同步过为 null
- `intervals`: **新增** — 已同步周期的详情列表（`IntervalSyncStatus[]`），含每个周期的 symbolCount、totalRows、lastSyncTime、lastTimestamp、estimatedMissingBars
- `configuredIntervals`: **新增** — 配置文件中该数据源启用的全部周期名称列表（`string[]`），用于前端区分已同步/未同步周期

#### Scenario: OKX 数据源已同步 3 个周期

- **WHEN** OKX 的 sessions 中包含 1m、3m、1D 三个周期的数据，配置中启用了 1m、3m、5m、15m、1D
- **THEN** 响应中 OKX 的 `intervalCount` 为 3
- **THEN** `intervals` 包含 3 个 `IntervalSyncStatus` 条目（1m、3m、1D）
- **THEN** `configuredIntervals` 为 `["1m", "3m", "5m", "15m", "1D"]`

### Requirement: IntervalSyncStatus 类型定义

单周期的同步状态 SHALL 包含以下字段：
- `interval`: K 线周期标识
- `symbolCount`: 该周期有同步记录的标的数
- `totalRows`: 该周期累计写入行数
- `lastSyncTime`: 该周期最近同步时间（ISO 8601）
- `lastTimestamp`: 该周期同步到的最后数据时间戳（Unix ms）
- `estimatedMissingBars`: **新增** — 自上次同步后预估缺失的 K 线根数。计算公式 `max(0, floor((Date.now() - lastTimestamp) / 周期毫秒数))`。仅在数据可计算时返回，无 lastTimestamp 时返回 0。

#### Scenario: 日线周期两天未同步

- **WHEN** 日线周期（1D）的 lastTimestamp 为 2026-06-15T00:00:00.000Z，当前时间为 2026-06-17T12:00:00.000Z
- **THEN** `estimatedMissingBars` 为 2
