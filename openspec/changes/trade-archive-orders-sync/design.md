## Context

Phase 2A 已完成 `archive` 模块的三大基础能力（`TradingEngineArchiveClient` 自有 gRPC 客户端含 `getOrdersHistory`、`parseInstrument`、`resolveInstrumentId`），Phase 2B 已完成 `syncFills`。`trade_orders` 表已在 `003-add-trade-archive.sql` 建好（`UNIQUE (instrument_id, order_id)`，18 个业务列）。

2C 的目标是把 orders 同步链路补齐。与 fills 的差异点：
- **orders 是状态会变的实体**（live → filled / canceled），因此幂等策略用 `DO UPDATE` 而非 `DO NOTHING`。
- **orders 为低频全量同步**（每日一次），时间窗口宽于 fills 的 2 天，但为防首次历史量过大，仍封装一个保守的 `ORDERS_LOOKBACK_MS`（默认 30 天，常量化便于调整）。
- **`lever` 类型转换**：DDL 中 `lever INTEGER`，proto/type 中是字符串，写入需 `parseInt` + 兜底。

## Goals / Non-Goals

**Goals:**
- 实现 `ArchiveService.syncOrders(client, now?)`，复用 2A 的 `resolveInstrumentId` / `parseInstrument` 与 `Writer` 连接。
- 幂等更新（`DO UPDATE`）保证订单状态随同步刷新，且不产生重复行。
- 完整字段映射，覆盖 `trade_orders` 全部 18 个业务列（含 `lever` 类型转换）。
- 与 `syncFills` 对称的分批写入（lesson-026 参数上限保护）。

**Non-Goals:**
- 不改动 proto / 迁移 SQL / gRPC 客户端（2A 已就绪）。
- 不实现触发调度（归 Phase 2D，本变更仅交付 `syncOrders` 原语）。
- 不实现 `trade_position_snapshots`（Phase 1.3，后续扩展）。

## Decisions

1. **`DO UPDATE` 而非 `DO NOTHING`** — fills 是终态（成交不可变），orders 状态可变。更新列含：`side, pos_side, order_type, sz, px, fill_sz, avg_px, state, category, c_time, u_time, pnl, fill_fee, fill_fee_ccy, lever, synced_at, raw_json`（排除 `instrument_id` / `order_id` 主键维度）。`DO UPDATE` 用 `EXCLUDED` 引用冲突行的拟插入值。
   - 备选：用 `DO NOTHING` + 先查后更 —— 多一次查询往返，且并发下仍有竞态，否决。

2. **`ORDERS_LOOKBACK_MS` 常量（默认 30 天）** — orders 每日全量，但无限历史首次同步会放大 gRPC 拉取与 PG 写入压力。封装常量，与 `FILLS_LOOKBACK_MS` 对称，后续 2D 调度可据实调整。
   - 备选：完全不限窗口（拉全部历史）—— 首跑风险高，否决。

3. **`lever` 字符串→INTEGER 转换** — `parseInt(lever, 10)`，非数字 / 空 → `null`。集中在一个私有 helper `parseLever`，避免散落。

4. **分批写入复用 `syncFills` 的 batch 计算** — `maxRowsPerBatch = floor(30000 / ORDERS_COLUMNS_PER_ROW)`，与 fills 一致，防 PG 65534 参数上限（lesson-026 / BUG-007）。

## Risks / Trade-offs

- **[Risk] `DO UPDATE` 在并发重复同步时短暂读到旧状态** → 单订单同步是单条 upsert，Postgres 行级锁保证最终一致；调度（2D）每日一次，无高频并发，风险可控。
- **[Risk] `lever` 解析失败静默丢数据** → 兜底 `null` 而非抛错；`raw_json` 始终存原始值，分析时可回源。
- **[Risk] `avg_px` / `px` 为可空字段** → 映射时允许 `null` 透传（DDL 中 `px` / `avg_px` 列为 nullable）。
