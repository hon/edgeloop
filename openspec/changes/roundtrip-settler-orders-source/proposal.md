## Why

`/summary/write` 页面的 RoundTrip 选择列表仅返回 3 条记录，但用户本月 OKX Swap 交易的实际 RoundTrip 远多于此。根因：`RoundTripSettler` 以 `trade_fills` 为唯一数据源，而 OKX `/trade/fills` 接口有 **2~3 天硬窗口限制**（忽略 `begin` 参数），导致更早的成交从未入库、历史 RoundTrip 全部缺失。`trade_fills` 只应作复盘细节，不应决定聚合结果。

## What Changes

- **BREAKING（逻辑）**：`RoundTripSettler` 主数据源从 `trade_fills` 切换为 `trade_orders`（OKX `/trade/orders-history` 无窗口限制，实测可拉全月）。
- `trade_fills` 继续增量拉取，仅作为 RoundTrip 复盘细节（`fill_detail_ids`），不参与聚合。
- `round_trips` 新增 `fill_detail_ids text[] NOT NULL DEFAULT '{}'` 列（经 trading 服务 bootstrap `ALTER TABLE` 添加，因该表由服务运行时自建、不在 migrations）。
- `FILLS_LOOKBACK_MS` 从 30 天改为 2 天并标注"对 `/fills` 无效，仅语义标注"（对齐 README/注释）。
- 修复 `instType` 默认 `SWAP` 盲区：`sync:fills` / `sync:orders` 遍历全品类（SWAP/SPOT/FUTURES/MARGIN/OPTION），避免非 Swap 成交静默丢失。

## Capabilities

### New Capabilities
<!-- 无新增 capability -->

### Modified Capabilities
- `data-storage--sync-engine--trade-archive-fills`: 修改 `FILLS_LOOKBACK_MS` 语义（2 天 + 无效标注），并补充"fills 仅作细节、不参与 RoundTrip 聚合"的边界说明。
- `data-storage--sync-engine--trade-archive-orders`: 补充 `sync:orders` 遍历全 instType 的需求（修复默认 SWAP 盲区）。
- `services--trading`: 修改 `RoundTripSettler` 数据源为 `trade_orders` + `fill_detail_ids` 关联需求。

## Impact

- **代码**：`src/services/trading/server/round-trip-settler.ts`（核心改造）、`src/services/trading/server/index.ts`（ALTER 加列）、`src/data-storage/sync-engine/src/archive/archive-service.ts`（常量 + instType 循环）、`src/data-storage/sync-engine/src/archive/engine-client.ts`（instType 透传）。
- **数据**：实施时需先跑 `sync:orders` 回填 `trade_orders`，重启 trading 触发 settler 重聚合；再跑 `sync:fills` 关联 `fill_detail_ids`。
- **API**：`GET /api/summary/round-trips` 返回的 RoundTrip 数量将显著增加（覆盖全月），`fill_detail_ids` 为新字段。
- **依赖**：无新依赖。Rust `okx.rs` 本次不改动（instType 循环在 TS 侧完成，避免重新编译 trading-engine）。
- **风险**：`trade_orders` 为订单级汇总（非逐笔），复盘细节靠 `trade_fills` 补充；历史 RoundTrip 的 `fill_detail_ids` 天然为空（OKX 窗口限制）。
