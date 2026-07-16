## Why

交易数据归档方案（ADR-005）的前端历史记录页当前无法展示委托价 `px`、订单类别 `category`、杠杆 `lever`、交易所 `exchange` 等关键字段。这些字段已在 OKX API 响应中存在，但解析管道（proto → Rust struct → Rust parser → TS 类型 → 前端）未透传，导致用户无法在页面查看订单的委托价与撤单原因。

Phase 0 是 ADR-005 执行排期（trade-data-archive-implementation-plan.md）的第一步，先行补全解析管道，为后续 Phase 1 建表、Phase 2 同步服务提供字段基础。

## What Changes

- proto `OrderHistoryInfo` 新增 4 个字段：`px`（委托价）、`category`（订单类别）、`lever`（杠杆）、`exchange`（交易所）。
- Rust `OrderHistoryInfo` struct 同步新增对应字段。
- Rust `okx.rs` `get_orders_history` parser 解析 OKX 响应中的 `px` / `category` / `lever` / `instType`（→ exchange）。
- TS `types.ts` `OrderHistoryInfo` 镜像类型同步新增。
- 前端 `TradingHistoryPage` 新增「委托价」列与「撤单原因」列（撤单原因由 `state` 字段映射）。

纯机械扩展，不涉及逻辑变更。

## Capabilities

### New Capabilities

<!-- 本次为已有 proto/struct 的字段扩展，无新增能力契约，仅为字段透传。 -->

### Modified Capabilities

<!-- 无 spec 级行为变更，仅字段透传，无需 delta spec。 -->

## Impact

- `src/trading-engine/core/proto/trading-engine.proto` — `OrderHistoryInfo` 消息新增 4 字段。
- `src/trading-engine/core/src/state/fills.rs` — `OrderHistoryInfo` struct 新增 4 字段。
- `src/trading-engine/core/src/broker/okx.rs` — `get_orders_history` parser 解析新增字段（影响 OKX 历史订单查询链路）。
- `src/services/live-trading/server/types.ts` — `OrderHistoryInfo` TS 镜像类型新增 4 字段。
- `TradingHistoryPage.tsx` — 历史记录表格新增列展示。
- 重启/重编译范围：Rust trading-engine（proto + struct + parser）、TS live-trading 服务、前端 crypto/web。
