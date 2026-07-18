## ADDED Requirements

### Requirement: 净持仓以 trade_fills 成交量为准
RoundTrip 结算器在累加每笔订单的成交量以判定净持仓归零时，SHALL 使用 `trade_fills` 中按 `order_id` 汇总的 `fill_qty` 之和，而非直接信任 `trade_orders.fill_sz`。当某订单在 `trade_fills` 中无对应明细时，SHALL 回落为 0（COALESCE）。

#### Scenario: OKX 拆单导致 trade_orders.fill_sz 不全
- **WHEN** 一笔 sell 订单在 `trade_orders` 中 `fill_sz=156`，但 `trade_fills` 中该 `order_id` 有 5 笔成交合计 `fill_qty=170`
- **THEN** 结算器计算该订单成交量为 170，group 净持仓正确归零并切出一个 RoundTrip

#### Scenario: trade_fills 无该订单明细
- **WHEN** 一笔订单在 `trade_fills` 中无 `order_id` 匹配
- **THEN** 该订单成交量取 0，不破坏净持仓累加

#### Scenario: 正常单 fill_sz 与 fills 一致
- **WHEN** 一笔订单的 `trade_orders.fill_sz` 与 `trade_fills` 汇总 `fill_qty` 相等
- **THEN** 结算结果与修正前完全一致，不引入回归
