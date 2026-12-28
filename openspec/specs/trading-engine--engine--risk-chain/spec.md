# RiskChain — 风控检查链

> trading-engine/core 的风控预检链，定义 RiskRule trait、RiskChain 编排器、6 条内置规则及 OrderManager 集成。

## Purpose

风控预检链 RiskRule、RiskContext、RiskChain、内置规则及 OrderManager 集成。

## Requirements

### Requirement: RiskRule trait

系统 SHALL 提供 `RiskRule` trait，包含以下方法：
- `fn name(&self) -> &str` — 返回规则唯一名称
- `async fn check(&self, order: &OrderStateMachine, ctx: &RiskContext) -> Result<(), Error>` — 执行风控检查

每个规则实现 `Send + Sync`，可在 `Vec<Box<dyn RiskRule>>` 中并行持有。

#### Scenario: RiskRule name returns identifier
- **WHEN** 调用 `rule.name()`
- **THEN** 返回非空字符串标识该规则

#### Scenario: RiskRule check passes
- **WHEN** 调用 `rule.check()` 且条件满足
- **THEN** 返回 `Ok(())`

#### Scenario: RiskRule check rejects
- **WHEN** 调用 `rule.check()` 且条件不满足
- **THEN** 返回 `Err(crate::Error::RiskRejection { rule: rule.name(), reason: ... })`

### Requirement: RiskContext

系统 SHALL 提供 `RiskContext` 结构体，包含风控检查所需的上下文信息：
- `market_type: MarketType` — 市场类型
- `symbol: String` — 标的标识
- `order_side: OrderSide` — 买卖方向
- `request_amount: Decimal` — 请求金额（quantity × price，市价单用 quantity）
- `limits: HashMap<String, Decimal>` — 风控限值配置（max_order_amount / max_position / min_trade_qty 等）
- `last_order_time: Option<i64>` — 上次下单 Unix 毫秒时间戳

#### Scenario: 为订单构造风控上下文
- **WHEN** `RiskChain.pre_check` 为订单构造 `RiskContext`
- **THEN** 上下文包含 `market_type`、`symbol`、`order_side`、`request_amount`、`limits` 和 `last_order_time`

### Requirement: RiskChain

系统 SHALL 提供 `RiskChain` 结构体，包含：
- `rules: Vec<Box<dyn RiskRule>>` — 已注册的风控规则列表
- `fn new(rules: Vec<Box<dyn RiskRule>>) -> Self` — 构造函数
- `async fn pre_check(&self, order: &OrderStateMachine) -> Result<(), Error>` — 执行全部规则

`pre_check` 内部流程：
1. 调用 `build_context(order)` 构造 `RiskContext`
2. 遍历 `rules`，逐条调用 `rule.check(order, &ctx)`
3. 任一规则返回 `Err` → 立即返回 `Err(Error::RiskRejection { rule: failed_rule.name(), reason })`
4. 全部通过 → 返回 `Ok(())`

#### Scenario: RiskChain all rules pass
- **WHEN** `pre_check` 执行且全部 6 条规则返回 `Ok`
- **THEN** 返回 `Ok(())`

#### Scenario: RiskChain single rule rejects
- **WHEN** `pre_check` 执行且 `max_order_amount` 规则拒绝
- **THEN** 返回 `Err(Error::RiskRejection { rule: "max_order_amount", reason: ... })`

#### Scenario: RiskChain empty rules
- **WHEN** `pre_check` 执行且规则列表为空
- **THEN** 返回 `Ok(())`

### Requirement: MaxOrderAmount 规则

系统 SHALL 提供 `MaxOrderAmount` 规则，检查单笔订单金额不超过上限。
- 构造参数：`limit: Decimal`
- 检查逻辑：`ctx.request_amount <= limit`
- 边界：等于 `limit` 时视为通过

#### Scenario: MaxOrderAmount 正常通过
- **WHEN** `request_amount=5000` 且 `limit=10000`
- **THEN** `check` 返回 `Ok(())`

#### Scenario: MaxOrderAmount 边界值
- **WHEN** `request_amount=10000` 且 `limit=10000`
- **THEN** `check` 返回 `Ok(())`

#### Scenario: MaxOrderAmount 拒绝
- **WHEN** `request_amount=15000` 且 `limit=10000`
- **THEN** `check` 返回 `Err(RiskRejection)`

### Requirement: MaxSlippage 规则

系统 SHALL 提供 `MaxSlippage` 规则，检查限价单价格偏离度不超过阈值。
- 构造参数：`max_slip: Decimal`（百分比，如 `5.0` 表示 5%）
- 检查逻辑：
  - 市价单（`params.price` 为 `None`）→ 直接通过
  - 限价单：`abs(price - ref_price) / ref_price * 100 <= max_slip`
- 参考价从 `ctx.limits["reference_price"]` 获取

#### Scenario: MaxSlippage 正常
- **WHEN** `price=51000`，参考价 `50000`，`max_slip=5.0`
- **THEN** `check` 返回 `Ok(())`（偏离 2% ≤ 5%）

#### Scenario: MaxSlippage 拒绝
- **WHEN** `price=55000`，参考价 `50000`，`max_slip=5.0`
- **THEN** `check` 返回 `Err(RiskRejection)`（偏离 10% > 5%）

#### Scenario: MaxSlippage 市价单跳过
- **WHEN** `price=None`（市价单）
- **THEN** `check` 返回 `Ok(())`

### Requirement: RateLimit 规则

系统 SHALL 提供 `RateLimit` 规则，检查下单频率不超过限制。
- 构造参数：`min_interval_ms: i64`（毫秒）
- 检查逻辑：
  - `last_order_time` 为 `None`（首次下单）→ 通过
  - `now - last_order_time >= min_interval_ms` → 通过
  - 否则拒绝
- 通过 `AtomicI64` 内部维护上次下单时间（跨 check 调用持久化）

#### Scenario: RateLimit 正常
- **WHEN** 距上次下单 3600000ms（1 小时），`min_interval_ms=1000`
- **THEN** `check` 返回 `Ok(())`

#### Scenario: RateLimit 首次下单
- **WHEN** `last_order_time` 为 `None`
- **THEN** `check` 返回 `Ok(())`

#### Scenario: RateLimit 拒绝
- **WHEN** 距上次下单 100ms，`min_interval_ms=1000`
- **THEN** `check` 返回 `Err(RiskRejection)`

### Requirement: MaxPosition 规则

系统 SHALL 提供 `MaxPosition` 规则，检查标的累计持仓不超过上限。
- 检查逻辑：`existing + request_qty <= limit`
  - `existing` 从 `ctx.limits["current_position"]` 获取
  - `request_qty` = `ctx.request_amount`
  - `limit` 从 `ctx.limits["max_position"]` 获取
- Sell 方向不检查（减少持仓不会超过上限）

#### Scenario: MaxPosition 正常
- **WHEN** 当前持仓 0.5，请求买入 1，上限 10
- **THEN** `check` 返回 `Ok(())`

#### Scenario: MaxPosition 拒绝
- **WHEN** 当前持仓 10，请求买入 1，上限 10
- **THEN** `check` 返回 `Err(RiskRejection)`

#### Scenario: MaxPosition Sell 跳过
- **WHEN** `order_side=Sell`
- **THEN** `check` 返回 `Ok(())`

### Requirement: MinTradeQty 规则

系统 SHALL 提供 `MinTradeQty` 规则，检查交易数量不低于下限。
- 构造参数：`min_qty: Decimal`
- 检查逻辑：`ctx.request_amount >= min_qty`

#### Scenario: MinTradeQty 正常
- **WHEN** `request_amount=0.01` 且 `min_qty=0.001`
- **THEN** `check` 返回 `Ok(())`

#### Scenario: MinTradeQty 边界值
- **WHEN** `request_amount=0.001` 且 `min_qty=0.001`
- **THEN** `check` 返回 `Ok(())`

#### Scenario: MinTradeQty 拒绝
- **WHEN** `request_amount=0.0001` 且 `min_qty=0.001`
- **THEN** `check` 返回 `Err(RiskRejection)`

### Requirement: TradingHours 规则

系统 SHALL 提供 `TradingHours` 规则，检查下单时间是否在交易时段内。
- 检查逻辑：
  - `MarketType::Crypto` → 始终通过
  - `MarketType::AStock` → 工作日 9:30-11:30 或 13:00-15:00（北京时间），不检查节假日
  - `MarketType::Forex` → 非周末（周六、周日拒绝），其余始终通过
  - `MarketType::Futures` → 始终通过（ponytail: 简化，后续补充夜盘规则）

#### Scenario: TradingHours Crypto 始终通过
- **WHEN** `market_type=Crypto`，任意时间
- **THEN** `check` 返回 `Ok(())`

#### Scenario: TradingHours AStock 非交易时段拒绝
- **WHEN** `market_type=AStock`，北京时间凌晨 3:00
- **THEN** `check` 返回 `Err(RiskRejection)`

#### Scenario: TradingHours AStock 交易时段通过
- **WHEN** `market_type=AStock`，北京时间周一 10:00
- **THEN** `check` 返回 `Ok(())`

#### Scenario: TradingHours Forex 周末拒绝
- **WHEN** `market_type=Forex`，北京时间周日
- **THEN** `check` 返回 `Err(RiskRejection)`

### Requirement: Error::RiskRejection

`crate::Error` 枚举 SHALL 新增变体 `RiskRejection { rule: String, reason: String }`。

#### Scenario: RiskRejection 包含规则名
- **WHEN** `max_order_amount` 规则拒绝
- **THEN** `Error::RiskRejection { rule: "max_order_amount", reason: "order amount 15000 exceeds limit 10000" }`

### Requirement: OrderManager 风控集成

`OrderManager` SHALL 新增以下变化：
- 字段：`risk_chain: Option<Arc<RiskChain>>`
- 方法：`pub async fn execute_order(&self, params: &CreateOrderParams) -> Result<OrderStatus, Error>`
  - 创建 `OrderStateMachine`（状态 `Pending`）
  - 若有 `risk_chain`，调用 `risk_chain.pre_check(&order).await?`
  - 暂存订单（不提交到真实 Broker）
  - 返回当前 `OrderStatus`

#### Scenario: execute_order 带风控通过
- **WHEN** 调用 `execute_order`，`risk_chain` 配置了 MaxOrderAmount(10000)，`amount=5000`
- **THEN** 返回 `Ok(OrderStatus::Pending)`

#### Scenario: execute_order 风控拒绝
- **WHEN** 调用 `execute_order`，`risk_chain` 配置了 MaxOrderAmount(10000)，`amount=15000`
- **THEN** 返回 `Err(Error::RiskRejection { rule: "max_order_amount", ... })`

#### Scenario: execute_order 无风控
- **WHEN** 调用 `execute_order`，`risk_chain=None`
- **THEN** 返回 `Ok(OrderStatus::Pending)`，跳过检查
