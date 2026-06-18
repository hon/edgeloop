## Why

管理员在数据同步总览页只能看到周期数量的数字（如"周期：3"），无法直观了解具体同步了哪些周期、各周期数据状态如何。在同步详情页选定条件后也无法预览该周期已同步数据的概况。这导致管理员在决定是否需要全量/增量同步时缺乏决策依据。

## What Changes

- **Overview 页卡片**："周期"改为"已同步"，显示具体周期名称标签（如 `3m, 15m, 1D`），时间从低到高排序
- **周期标签交互**：已同步周期蓝色可点击，未同步周期灰色禁用。点击已同步周期后卡片统计数据切换为该周期数据（标的、待同步、行数、最近同步），再次点击回到聚合视图
- **"待同步"字段**：新增 `estimatedMissingBars`，表示自上次同步以来市场新产生了多少根 K 线尚未入库。仅在选中具体周期时展示，聚合视图不展示
- **Sync 详情页预览**：用户选择数据源 + 时间周期后，在配置面板下方自动展示该周期的同步状态（标的、待同步、行数、最近同步）
- **后端 API 扩展**：`GET /sync/status` 响应新增 `intervals` 和 `configuredIntervals` 字段；`GET /sync/status/:exchange` 响应新增 `estimatedMissingBars` 字段。旧字段不变，向后兼容

## Capabilities

### New Capabilities
- `sync-interval-status`: 管理员数据同步页面按周期维度的状态展示——overview 页点击周期标签切换统计视图，sync 详情页选择条件后自动预览同步状态。包含周期排序、标签交互、待同步估算逻辑

### Modified Capabilities
- `apps--admin--sync-management`: `ExchangeSyncSummary` 新增 `intervals`（已同步周期详情列表）和 `configuredIntervals`（配置中全部周期）字段；`IntervalSyncStatus` 新增 `estimatedMissingBars`（预估缺失 K 线根数）字段

## Impact

- **后端**: `src/ai-orchestrator/server/src/routes/admin.ts` — `aggregateExchangeStatus` 和 `aggregateIntervalStatus` 函数增加新字段
- **前端类型**: `src/apps/admin/web/src/types.ts` — `ExchangeSyncSummary` 和 `IntervalSyncStatus` 扩展
- **前端组件**: `src/apps/admin/web/src/components/sync/SyncOverview.tsx` — 布局改造 + 周期标签 + 状态切换
- **前端组件**: `src/apps/admin/web/src/components/sync/ExchangeDetail.tsx` — 新增同步状态预览面板
- **Mock**: `src/apps/admin/web/src/test/mocks/handlers.ts` — 新增字段
- **不影响**: 快速同步面板、同步日志面板、同步配置页、同步执行流程
