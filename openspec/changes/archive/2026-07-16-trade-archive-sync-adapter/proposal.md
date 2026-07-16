## Why

交易数据归档排期（源自 ADR-005）的 Phase 1 已完成 PG 三张归档表（`trade_fills` / `trade_orders` / `trade_position_snapshots`，FK 引用 `instruments.id`）。但要填满这些表，需要一条从 OKX API 到 PG 的同步链路。Phase 2A 是这条链路的基础层：建立 sync-engine 的「自有 gRPC 客户端」和 `ArchiveService`，为后续 2B（fills 同步）/ 2C（orders 同步）提供取数与「标的解析 + 幂等写入」能力。

关键约束：sync-engine 处于依赖层级下层（`data-storage`），**不能 import `services/live-trading`**（违反 §5 静态依赖规则会被 arch-guardian 拦截）。因此必须复用 `trading-engine/core/proto/trading-engine.proto` 契约、参考 `EngineClient` 实现**自有** gRPC 客户端，运行时调 Rust `trading-engine` 的 `get_fills` / `get_orders_history`。

## What Changes

- **新增 archive 模块**（`src/data-storage/sync-engine/src/archive/`）：
  - `engine-client.ts`：参考 `services/live-trading/server/engine-client.ts`，实现自有 `TradingEngineArchiveClient`，封装 `getFills()` / `getOrdersHistory()` 两个 RPC。复用 `trading-engine.proto` 契约，proto 路径相对 `trading-engine/core/proto/`。**不 import `services/live-trading`**。
  - `archive-service.ts`：实现 `ArchiveService`，负责「取数 → 解析标的 → 映射 PG 行 → 幂等写入」的管线核心：
    1. 将 OKX `instId`（如 `PUMP-USDT-SWAP`）解析为 `(symbol, instrument_type)`（如 `PUMP-USDT` + `perpetual`）；
    2. 查 `instruments` 表得 UUID `id`；查不到则按 `(exchange, symbol)` 幂等 upsert 一条最小 `instruments` 行（`instrument_type` 按解析结果、`market_type='crypto'`、`exchange='OKX'`），再取 `id`——保证 FK 永不悬空；
    3. PG 连接复用 `sync-engine` 现有 `Writer`（通过 `getSql()` 执行 instruments 查询与 upsert）。
- **导出能力**：在 `src/data-storage/sync-engine/src/index.ts` 导出 `ArchiveService` 与 `TradingEngineArchiveClient`，供 2B/2C 及 CLI 后续复用。
- **不涉及**：fills/orders 的具体映射与 upsert 逻辑（属 2B/2C），本变更只建立适配器接口与管线骨架。

## Capabilities

### New Capabilities
- `data-storage--sync-engine--trade-archive-sync`: 交易数据归档同步能力——sync-engine 自有 gRPC 客户端封装 get_fills/get_orders_history，以及 ArchiveService 的「instId 解析 → instruments 查/upsert → 映射 PG 行 → 幂等写入」管线，PG 连接复用现有 Writer。

### Modified Capabilities
<!-- 无 requirement 级变更。trade-archive-schema（表结构）已完成，本变更不改动其契约。 -->

## Impact

- **新增文件**：
  - `src/data-storage/sync-engine/src/archive/engine-client.ts`
  - `src/data-storage/sync-engine/src/archive/archive-service.ts`
  - `src/data-storage/sync-engine/src/archive/types.ts`（archive 模块内部类型，如解析后的标的）
- **修改文件**：
  - `src/data-storage/sync-engine/src/index.ts` — 新增导出
- **依赖/复用**：
  - `trading-engine/core/proto/trading-engine.proto`（契约，只读复用）
  - `@grpc/grpc-js` + `@grpc/proto-loader`（已在 live-trading 声明依赖，sync-engine 需确认或复用 workspace 依赖）
  - `src/data-storage/sync-engine/src/sink/writer.ts` 的 `Writer.getSql()` / `insertInstruments()`
  - `instruments` 表（002）、`trade_fills` / `trade_orders`（003）
- **不受影响**：`services/live-trading` 不做任何改动（依赖规则要求）。
