## ADDED Requirements

### Requirement: 净持仓以 trade_fills 成交量为准
RoundTrip 结算器在累加每笔订单的成交量以判定净持仓归零时，SHALL 优先使用 `trade_fills` 中按 `order_id` 汇总的 `fill_qty` 之和，而非直接信任 `trade_orders.fill_sz`。当某订单在 `trade_fills` 中无对应明细时，SHALL 回落为 `trade_orders.fill_sz` 本身（旧算法数据源），不得回落 0。

#### Scenario: OKX 拆单导致 trade_orders.fill_sz 不全
- **WHEN** 一笔 sell 订单在 `trade_orders` 中 `fill_sz=156`，但 `trade_fills` 中该 `order_id` 有 5 笔成交合计 `fill_qty=170`
- **THEN** 结算器计算该订单成交量为 170，group 净持仓正确归零并切出一个 RoundTrip

#### Scenario: trade_fills 无该订单明细但 trade_orders 有 fill_sz
- **WHEN** 一笔订单在 `trade_fills` 中无 `order_id` 匹配，但其 `trade_orders.fill_sz` 有值（如 OKX 窗口外旧单）
- **THEN** 该订单成交量取 `fill_sz` 参与净持仓累加；若整组归零则正常结算，不得因回落 0 导致整组丢失

#### Scenario: 正常单 fill_sz 与 fills 一致
- **WHEN** 一笔订单的 `trade_orders.fill_sz` 与 `trade_fills` 汇总 `fill_qty` 相等
- **THEN** 结算结果与修正前完全一致，不引入回归

### Requirement: 开平仓方向按 pos_side 判定
`round-trip-settler` 在结算单个 RoundTrip 时，SHALL 依据 `pos_side` 推导开仓/平仓方向，不得写死 `side`：
- `pos_side = 'long'`：buy = 开仓(entry)、sell = 平仓(exit)
- `pos_side = 'short'`：sell = 开仓(entry)、buy = 平仓(exit)

`entry_time` / `exit_time` / `net_pnl` / `entry_order_ids` / `exit_order_ids` 均 SHALL 跟随正确方向取值；notional 回退公式 `closeNotional - openNotional - fees` 的 open/close 取数也跟随方向。

#### Scenario: short 组 sell 开空、buy 平空
- **WHEN** `pos_side='short'`，组内有 sell（开空）与 buy（平空）各一笔
- **THEN** entry_time 取自 sell 单的 c_time，exit_time 取自 buy 单的 u_time，net_pnl 取 buy 单（平仓单）的 pnl

#### Scenario: long 组行为不变
- **WHEN** `pos_side='long'`，buy 开仓、sell 平仓
- **THEN** 与修复前一致（entry=buy、exit=sell、pnl 取 sell 单）

#### Scenario: short 组 pnl 不再为 0
- **WHEN** short 组平仓单（buy）在 `trade_orders.pnl` 有值
- **THEN** net_pnl 取该值，而非因方向写反误走回退公式得 0
