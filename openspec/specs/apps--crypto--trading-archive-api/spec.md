

## Purpose

已归档成交与订单的读取 API 契约。

## Requirements

### Requirement: 归档成交读取 API
`live-trading` 服务 SHALL 提供 `GET /api/archive/fills`，从本地 PG 的 `trade_fills` 表读取成交明细，JOIN `instruments` 还原 OKX `instId`，返回与现有 `FillsReply`（`{ fills: [...] }`）兼容的结构。

#### Scenario: 正常读取归档成交
- **WHEN** 前端请求 `GET /api/archive/fills?exchange=OKX&begin=<ts>&end=<ts>&limit=100`
- **THEN** 服务返回 200 与 `{ fills: [{ instId, side, fillPx, fillQty, fee, pnl, fillTime, ... }] }`，字段与现有 `/api/trade/fills` 响应一致

#### Scenario: 时间范围过滤
- **WHEN** 请求携带 `begin` / `end` 参数
- **THEN** 仅返回 `fill_time` 落在 `[begin, end]` 区间内的记录（按 `fill_time DESC` 排序，最多 `limit` 条）

### Requirement: 归档订单读取 API
`live-trading` 服务 SHALL 提供 `GET /api/archive/orders`，从本地 PG 的 `trade_orders` 表读取历史订单，JOIN `instruments` 还原 OKX `instId`，返回与现有 `OrdersHistoryReply`（`{ orders: [...] }`）兼容的结构。

#### Scenario: 正常读取归档订单
- **WHEN** 前端请求 `GET /api/archive/orders?exchange=OKX&begin=<ts>&end=<ts>&limit=100`
- **THEN** 服务返回 200 与 `{ orders: [{ instId, side, posSide, orderId, sz, fillSz, avgPx, state, cTime, pnl, fillFee, px, category, lever, exchange, ... }] }`，字段与现有 `/api/trade/orders-history` 响应一致

#### Scenario: 时间范围过滤
- **WHEN** 请求携带 `begin` / `end` 参数
- **THEN** 仅返回 `c_time` 落在 `[begin, end]` 区间内的记录（按 `c_time DESC` 排序，最多 `limit` 条）
