## ADDED Requirements

### Requirement: 开平仓方向按 pos_side 判定
`round-trip-settler` 在结算单个 RoundTrip 时，SHALL 依据 `pos_side` 推导开仓/平仓方向，不得写死 `side`：
- `pos_side = 'long'`：buy = 开仓(entry)、sell = 平仓(exit)
- `pos_side = 'short'`：sell = 开仓(entry)、buy = 平仓(exit)

`entry_time` / `exit_time` / `net_pnl` / `entry_order_ids` / `exit_order_ids` 均 SHALL 跟随正确方向取值。

#### Scenario: short 组 entry=buy 平仓、exit=sell 开仓
- **WHEN** `pos_side='short'`，组内有 sell（开空）与 buy（平空）各一笔
- **THEN** entry_time 取自 sell 单的 c_time，exit_time 取自 buy 单的 u_time，net_pnl 取 buy 单（平仓单）的 pnl

#### Scenario: long 组行为不变
- **WHEN** `pos_side='long'`，buy 开仓、sell 平仓
- **THEN** 与修复前一致（entry=buy、exit=sell、pnl 取 sell 单）

#### Scenario: short 组 pnl 不再为 0
- **WHEN** short 组平仓单（buy）在 `trade_orders.pnl` 有值
- **THEN** net_pnl 取该值，而非因方向写反误走回退公式得 0

## ADDED Requirements

### Requirement: trade_fills 缺失时回落 trade_orders.fill_sz（非 0）
`round-trip-settler` 在 `runOnce` 以 `trade_fills` 权威成交量聚合时，SHALL 在 `trade_fills` 无匹配该 `order_id` 时回落 `trade_orders.fill_sz`，不得回落 0。

#### Scenario: OKX 窗口外旧单不丢
- **WHEN** 某订单超出 OKX `trade_fills` 返回窗口（LEFT JOIN 无匹配），但其 `trade_orders.fill_sz` 有值
- **THEN** 以 `fill_sz` 参与净持仓计算；若整组归零则正常结算，不得因回落 0 导致净持仓误判为未归零而整组丢失

#### Scenario: 有明细时以 trade_fills 为准
- **WHEN** 某订单在 `trade_fills` 有明细（OKX 拆单场景）
- **THEN** 以 `SUM(fill_qty)` 为权威成交量，覆盖 `trade_orders.fill_sz`
