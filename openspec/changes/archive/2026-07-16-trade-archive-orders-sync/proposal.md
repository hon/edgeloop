## Why

ADR-005（本地交易数据归档）的 Phase 2C 实施：在已完成 Phase 2A（自有 gRPC 客户端 + `ArchiveService` 基础能力）与 Phase 2B（fills 同步）的基础上，补齐 **orders 同步** 能力。当前 `trade_orders` 表已建好（003 迁移），但尚无代码将 OKX 历史订单同步进 PG。orders 是复盘 / 撤单原因分析 / 杠杆监控的核心数据源，须与 fills 一样落地本地归档。

## What Changes

- 在 `ArchiveService` 新增 `syncOrders(client, now?)` 方法：经 `TradingEngineArchiveClient.getOrdersHistory()` 拉取历史订单，逐条 `resolveInstrumentId(instId)` 解析外键，映射为 `trade_orders` 行并写入 PG。
- 写入采用 `ON CONFLICT (instrument_id, order_id) DO UPDATE` 更新状态（与 fills 的 `DO NOTHING` 不同：订单状态会随时间变化，须更新而非忽略）。
- 复用既有 `resolveInstrumentId`、`parseInstrument`、分批写入逻辑（lesson-026 参数上限保护）。
- 新增 `syncOrders` 单元测试，验证全量拉取、字段映射、幂等更新语义。

## Capabilities

### New Capabilities
- `data-storage--sync-engine--trade-archive-orders`: 定义 `ArchiveService.syncOrders` 将 OKX 历史订单同步到 `trade_orders` 的能力，含字段映射、FK 解析、幂等更新（DO UPDATE）语义。

### Modified Capabilities
<!-- 无 spec 级行为变更；2A 的 ArchiveService 基础能力、2B 的 trade_archive-fills 不受影响 -->

## Impact

- 修改文件：`src/data-storage/sync-engine/src/archive/archive-service.ts`（新增 `syncOrders` + orders 列常量）、`src/data-storage/sync-engine/test/archive-service.test.ts`（新增测试）、`src/data-storage/sync-engine/src/archive/README.md` 与根 `README.md`（文档同步）。
- 依赖：复用 `TradingEngineArchiveClient.getOrdersHistory()`（已在 2A 实现）、`resolveInstrumentId`（2A）、`parseInstrument`（2A）、`Writer.getSql()`。
- 不新建文件、不新增依赖、不改动 proto / 迁移 SQL（表结构已在 003 就绪）。
- 注意：`trade_orders.lever` 为 `INTEGER`，而 `OrderHistoryInfo.lever` 为字符串，写入时需 `parseInt` 并兜底（非数字 → `NULL`）。
