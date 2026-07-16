## Why

Phase 1 已在 PG 建好 `trade_fills` 归档表（含 `instrument_id` 外键、`UNIQUE(instrument_id, trade_id)`），Phase 2A 已实现 sync-engine 自有 gRPC 客户端（`TradingEngineArchiveClient.getFills()`）与标的解析原语（`resolveInstrumentId()`）。但归档表仍是空表——尚无代码将 OKX 成交明细落盘。本变更实现 Phase 2B「fills 同步」，让 `trade_fills` 真正被填充，是 ADR-005「2 天窗口内必同步」约束的首个落地路径（2 天过期窗口逼 makes fills 先于 orders）。

## What Changes

- 在 `ArchiveService` 新增 `syncFills()`：经自有 gRPC 客户端拉取最近 2 天成交，逐条解析 `instId → instruments.id`，映射为 `trade_fills` 行。
- 映射后的行经 `ON CONFLICT (instrument_id, trade_id) DO NOTHING` 幂等 upsert，保证重复同步不报错、不重复。
- 新增单元测试：模拟 OKX 响应，验证 upsert 幂等性（同 trade_id 写入两次只落一行）。

## Capabilities

### New Capabilities
- `data-storage--sync-engine--trade-archive-fills`: fills 同步能力——从 Rust trading-engine `get_fills` 拉取成交，幂等写入 `trade_fills`。

### Modified Capabilities
<!-- 仅实现细节，无 spec 级行为变更 -->

## Impact

- 受影响代码：`src/data-storage/sync-engine/src/archive/archive-service.ts`（新增 `syncFills`）、新增测试文件。
- 依赖：复用 2A 的 `TradingEngineArchiveClient`、`parseInstrument`、`resolveInstrumentId`、`Writer.getSql()`、`trade_fills` 表结构（`003-add-trade-archive.sql`）。
- 外部依赖：运行时调用 Rust `trading-engine` gRPC（与 2A 相同，无新增依赖）。
- 不影响任何上层服务（data-storage 为下层，不反向依赖）。
