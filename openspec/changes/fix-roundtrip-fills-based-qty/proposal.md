## Why

用户报告：OKX 上某笔 VIRTUAL-USDT 订单（北京时间 7/18 00:04 开仓 → 00:05 平仓）已完全平仓，但 `round_trips` 表里没有生成对应的 RoundTrip。

根因已定位：`round-trip-settler` 用 `trade_orders.fill_sz` 累加算净持仓。当 OKX 把一笔订单拆成多笔成交时，`/trade/orders-history` 返回的订单层 `fillSz` 汇总不全（例如 16:05 那笔 sell 真实成交 170，订单层只记 156）。净持仓算成 +43（未归零），settler 据此正确地不切分 RoundTrip——但真实持仓已归零，导致 RoundTrip 缺失。

权威数据源是 `trade_fills`（成交明细，`/trade/fills`），按 `order_id` 汇总 `fill_qty` 得到真实成交量，重算 VIRTUAL-USDT long 组净持仓 = 0（确认已平仓）。

## What Changes

- **修正净持仓计算的数据源**：`round-trip-settler.runOnce` 在扫描订单时，每笔订单的成交量 `fill_sz` 改为从 `trade_fills` 按 `order_id` 求和 `fill_qty` 得到，替代直接信任 `trade_orders.fill_sz`。
- `trade_orders` 仍提供 `avg_px` / `pnl` / `fill_fee` / `order_id` / `c_time` / `u_time` 等定价与复盘字段，仅成交量字段被修正。
- 其余 RoundTrip 切分逻辑（归零边界、幂等插入、`fill_detail_ids` 关联）不变。

## Capabilities

### New Capabilities
- `services--trading--round-trip-settler`: RoundTrip 结算器的净持仓计算契约——成交量以 `trade_fills.fill_qty` 按 `order_id` 汇总为准，确保 OKX 拆单场景下净持仓判定正确。

### Modified Capabilities
<!-- 无现有 spec 变更 -->

## Impact

- 代码：`src/services/trading/server/round-trip-settler.ts`（`runOnce` 查询 + `OrderRow.fill_sz` 取值路径）
- 测试：`src/services/trading/server/test/round-trip-settler.test.ts`（新增拆单导致 `fill_sz` 不全的用例）
- 数据：重跑 settler 后，VIRTUAL-USDT long 组（7/17）将正确生成 1 条 RoundTrip；其他组净持仓结果不变（已用 fills 汇总验证与 `trade_orders.fill_sz` 一致）
- 依赖：无新依赖
