## Purpose

定义 `services/trading` 聚合进程内 RoundTrip 结算器（`round-trip-settler`）的行为契约：从 `trade_orders` + `trade_fills` 聚合出「同一 (instrument_id, pos_side) 从开仓到全部平仓归零」的完整交易，作为复盘/总结的真相源。
## Requirements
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

### Requirement: 同一 (instrument, pos_side) 组内多笔 RoundTrip 按 LIFO 账本拆分
`round-trip-settler` SHALL 按时间升序维护未平开仓栈（LIFO——后进先出，与 OKX 历史订单页「每笔平仓对应最近开仓」展示口径一致），每笔平仓单从栈顶依次冲抵最近的开仓；当某一开仓被完全冲抵（弹栈）即计入本笔平仓的 `consumed` 列表，该平仓单量耗尽且 `consumed` 非空时切出一个独立 RoundTrip（entry 取 `consumed` 中最早被冲抵开仓的 `c_time`，exit 取触发闭合的平仓单 `u_time`/`c_time`）。此机制 SHALL 支持交错开平仓（如 开A→开B→平B→平A 拆为独立两笔），而非合并为单笔。

#### Scenario: 交错开平仓正确拆分为两笔
- **WHEN** 同一 (instrument, pos_side) 组按时间顺序为 开181→开170→平170→平181（成交量均经 trade_fills 确认）
- **THEN** 结算器产出 2 个 RoundTrip：其一 entry=开170 的 c_time / exit=平170 的 u_time，其二 entry=开181 的 c_time / exit=平181 的 u_time；不产出来源合并的单一 RoundTrip

#### Scenario: 平仓量跨多笔开仓冲抵
- **WHEN** 栈中有 开A(50)→开B(50)（B 在栈顶），一笔平仓(80)从栈顶依次冲抵 B、A
- **THEN** B 完全闭合切出 RoundTrip（exit=该平仓 u_time），A 剩余 20 继续挂账；后续平仓冲抵剩余 A

### Requirement: 成交量缺失时不再产生错误净值
当某订单 `trade_fills` 完全缺失而回退 `trade_orders.fill_sz` 时，SHALL 以「该订单回退量与对手方实际成交量中较小且非零者」作为当次冲抵量，剩余量继续挂账，不得因 fill_sz 偏小（如 BNB 94 vs 实际 125）导致整组净值算错而丢弃。

#### Scenario: 开仓 fill_sz 偏小但平仓实际量已知
- **WHEN** 开仓单 `fill_sz=94`（trade_fills 缺失）回退 94，对应平仓单 `trade_fills` 汇总=125
- **THEN** 当次冲抵取较小值 94，开仓侧剩余 0（实际应 125，但数据缺口下至少不报错、不丢组）；若同组另有正确成交量则继续归零

#### Scenario: 整组 trade_fills 缺失且 fill_sz 可信
- **WHEN** 整组订单 `trade_fills` 皆缺失，但 `fill_sz` 买卖双方相等（如 BTC 0.5/0.5）
- **THEN** 回退 fill_sz 后净持仓正确归零，正常结算（修复前因浮点残差 0.09 被阻断，现以 1e-9 容差归零）

### Requirement: 归零判定使用 1e-9 容差，杜绝浮点残差阻断
结算器判定「某开仓被完全冲抵」及「整组净持仓归零」时，SHALL 使用 `Math.abs(remaining) < 1e-9` 容差，而非严格相等。1e-9 远小于 OKX 最小变动单位（0.001），不会把真实未平持仓（如净 +0.09 的真实误差量级）误判为归零。

#### Scenario: 浮点累加残差 0.09 仍正确归零
- **WHEN** 某组买卖成交量理论相等，但因 double 累加产生 0.09 量级的残差
- **THEN** 结算器在容差内判定归零并切出 RoundTrip，不丢弃该组

### Requirement: entry_time / exit_time 禁止 NULL 入库
`entry_time` SHALL 取开仓单 `c_time`（非空，OKX 必填）。`exit_time` SHALL 优先取平仓单 `u_time`；`u_time` 为 NULL 时回落该平仓单 `c_time`；仍为空时回落同组最后订单 `c_time`。插入前经 `::timestamptz` 强转，确保满足 `round_trips.exit_time NOT NULL` 约束，不产生 NULL 插入失败或幂等键 NULL 碰撞。

#### Scenario: 平仓单 u_time 为 NULL
- **WHEN** 触发闭合的平仓单 `u_time` 为 NULL
- **THEN** exit_time 取该平仓单 `c_time`，RoundTrip 正常入库且幂等键有效

#### Scenario: 开仓单 entry_time 恒非空
- **WHEN** 切出任意 RoundTrip
- **THEN** entry_time 取自开仓单 c_time，不为 NULL

