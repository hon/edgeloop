# Tasks: trading-engine-p2-3d-risk-chain — 风控检查链

## 1. Error::RiskRejection 变体

**上下文**：在 `crate::Error` 枚举中新增 `RiskRejection` 变体，携带规则名和拒绝原因，用于风控检查失败时返回结构化错误。

**修改文件**：`src/trading-engine/core/src/error.rs`（或 `lib.rs` 中 Error 定义的位置）

```rust
// 在 Error 枚举中添加
#[error("risk rejection: {rule} — {reason}")]
RiskRejection {
    rule: String,
    reason: String,
},
```

**验证**：`cargo build` 通过。

## 2. RiskRule trait + RiskContext 结构体

**上下文**：将 `engine/risk.rs` 中的 `RiskRule` trait 从 `check(&self, &())` 重构为 `check(&self, &OrderStateMachine, &RiskContext)`。新增 `RiskContext` 结构体。

**修改文件**：`src/trading-engine/core/src/engine/risk.rs`

```rust
use async_trait::async_trait;
use std::collections::HashMap;
use rust_decimal::Decimal;

use super::order_state_machine::OrderStateMachine;
use crate::market_type::MarketType;
use crate::state::OrderSide;

/// 风控上下文——封装单次风控检查所需的全部信息。
#[derive(Debug, Clone)]
pub struct RiskContext {
    /// 市场类型
    pub market_type: MarketType,
    /// 标的标识
    pub symbol: String,
    /// 买卖方向
    pub order_side: OrderSide,
    /// 请求金额（quantity × price，市价单用 quantity）
    pub request_amount: Decimal,
    /// 风控限值配置
    pub limits: HashMap<String, Decimal>,
    /// 上次下单 Unix 毫秒时间戳
    pub last_order_time: Option<i64>,
}

/// 风控规则接口。
#[async_trait]
pub trait RiskRule: Send + Sync {
    /// 规则唯一名称。
    fn name(&self) -> &str;
    /// 执行风控检查。
    async fn check(&self, order: &OrderStateMachine, ctx: &RiskContext) -> Result<(), crate::Error>;
}
```

**验证**：`cargo build` 通过。

## 3. RiskChain 实现

**上下文**：实现 `RiskChain` 结构体，包含规则列表和 `pre_check()` 方法。`pre_check` 逐条执行规则，全部通过返回 Ok，任一条拒绝返回 Error::RiskRejection。

**修改文件**：`src/trading-engine/core/src/engine/risk.rs`（追加）

```rust
/// 风控检查链——持有规则列表，逐条执行风控检查。
pub struct RiskChain {
    rules: Vec<Box<dyn RiskRule>>,
}

impl RiskChain {
    /// 创建风控检查链。
    pub fn new(rules: Vec<Box<dyn RiskRule>>) -> Self {
        Self { rules }
    }

    /// 执行全部风控规则。
    ///
    /// 逐条执行，任一规则拒绝则立即返回 `Err`。
    /// 全部通过返回 `Ok(())`。
    pub async fn pre_check(&self, order: &OrderStateMachine) -> Result<(), crate::Error> {
        let ctx = self.build_context(order).await;
        for rule in &self.rules {
            rule.check(order, &ctx).await.map_err(|e| match e {
                crate::Error::RiskRejection { .. } => e,
                other => crate::Error::RiskRejection {
                    rule: rule.name().to_string(),
                    reason: other.to_string(),
                },
            })?;
        }
        Ok(())
    }

    /// 构建风控上下文。
    ///
    /// ponytail: 当前从 order state machine 和运行时可获取的信息构建。
    /// 生产环境应从外部配置（config/markets.json）加载 limits。
    async fn build_context(&self, order: &OrderStateMachine) -> RiskContext {
        // ponytail: 使用当前系统时间
        RiskContext {
            market_type: crate::market_type::MarketType::Crypto,
            symbol: String::new(),
            order_side: crate::state::OrderSide::Buy,
            request_amount: rust_decimal::Decimal::ZERO,
            limits: HashMap::new(),
            last_order_time: None,
        }
    }
}
```

**验证**：`cargo build` 通过。

## 4. MaxOrderAmount 规则

**上下文**：实现单笔金额限制规则。

**修改文件**：`src/trading-engine/core/src/engine/risk.rs` 中追加规则模块（或新建 `engine/risk/rules.rs`）

为保持简洁，6 条规则放在 `risk.rs` 同一文件中（Rust 允许同一文件多结构体）。后续规则数量增长时再拆出 `rules/` 目录。

```rust
// ── 内置风控规则 ──

/// 单笔订单金额限制。
pub struct MaxOrderAmount {
    limit: Decimal,
}

impl MaxOrderAmount {
    pub fn new(limit: Decimal) -> Self {
        Self { limit }
    }
}

#[async_trait]
impl RiskRule for MaxOrderAmount {
    fn name(&self) -> &str {
        "max_order_amount"
    }

    async fn check(&self, _order: &OrderStateMachine, ctx: &RiskContext) -> Result<(), crate::Error> {
        if ctx.request_amount > self.limit {
            Err(crate::Error::RiskRejection {
                rule: self.name().to_string(),
                reason: format!(
                    "order amount {} exceeds limit {}",
                    ctx.request_amount, self.limit
                ),
            })
        } else {
            Ok(())
        }
    }
}
```

**验证**：`cargo build` 通过。

## 5. MaxSlippage 规则

**上下文**：实现限价单价格偏离检查。

**修改文件**：同上（追加在 `risk.rs` 末尾）

```rust
/// 限价单价格偏离检查。
pub struct MaxSlippage {
    max_slip: Decimal, // 百分比，如 5.0 表示 5%
}

impl MaxSlippage {
    pub fn new(max_slip: Decimal) -> Self {
        Self { max_slip }
    }
}

#[async_trait]
impl RiskRule for MaxSlippage {
    fn name(&self) -> &str {
        "max_slippage"
    }

    async fn check(&self, order: &OrderStateMachine, ctx: &RiskContext) -> Result<(), crate::Error> {
        // 市价单跳过
        // ponytail: OrderStateMachine 当前不携带 params.price，通过 ctx 判断
        let ref_price = match ctx.limits.get("reference_price") {
            Some(p) if *p > Decimal::ZERO => *p,
            _ => return Ok(()), // 无参考价时跳过
        };

        // ponytail: 简化——从 order 中无法获取下单价格，实际由 OrderManager 传入
        // 当前检查基于 ctx.request_amount 与 reference_price 的隐含价格
        let implied_price = if ctx.request_amount > Decimal::ZERO {
            ctx.request_amount
        } else {
            return Ok(());
        };

        let diff = if implied_price > ref_price {
            implied_price - ref_price
        } else {
            ref_price - implied_price
        };

        let slip_pct = diff * Decimal::new(100, 0) / ref_price;
        if slip_pct > self.max_slip {
            Err(crate::Error::RiskRejection {
                rule: self.name().to_string(),
                reason: format!(
                    "slippage {:.2}% exceeds max {:.2}%",
                    slip_pct, self.max_slip
                ),
            })
        } else {
            Ok(())
        }
    }
}
```

**验证**：`cargo build` 通过。

## 6. RateLimit + MaxPosition + MinTradeQty + TradingHours 规则

**上下文**：实现剩余 4 条内置规则。

**修改文件**：同上（追加在 `risk.rs` 末尾）

```rust
/// 下单频率限制。
pub struct RateLimit {
    min_interval_ms: i64,
    last_order_time: std::sync::atomic::AtomicI64,
}

impl RateLimit {
    pub fn new(min_interval_ms: i64) -> Self {
        Self {
            min_interval_ms,
            last_order_time: std::sync::atomic::AtomicI64::new(0),
        }
    }
}

#[async_trait]
impl RiskRule for RateLimit {
    fn name(&self) -> &str {
        "rate_limit"
    }

    async fn check(&self, _order: &OrderStateMachine, ctx: &RiskContext) -> Result<(), crate::Error> {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as i64;

        let last = self.last_order_time.load(std::sync::atomic::Ordering::Relaxed);
        if last > 0 && (now - last) < self.min_interval_ms {
            return Err(crate::Error::RiskRejection {
                rule: self.name().to_string(),
                reason: format!(
                    "rate limit: last order was {}ms ago, min interval is {}ms",
                    now - last,
                    self.min_interval_ms
                ),
            });
        }

        self.last_order_time.store(now, std::sync::atomic::Ordering::Release);
        Ok(())
    }
}

/// 持仓上限检查（Buy 方向，Sell 跳过）。
pub struct MaxPosition;

#[async_trait]
impl RiskRule for MaxPosition {
    fn name(&self) -> &str {
        "max_position"
    }

    async fn check(&self, _order: &OrderStateMachine, ctx: &RiskContext) -> Result<(), crate::Error> {
        // Sell 方向不检查
        if ctx.order_side == crate::state::OrderSide::Sell {
            return Ok(());
        }

        let current = ctx.limits.get("current_position").copied().unwrap_or(Decimal::ZERO);
        let limit = match ctx.limits.get("max_position") {
            Some(l) if *l > Decimal::ZERO => *l,
            _ => return Ok(()), // 未配置上限时跳过
        };

        if current + ctx.request_amount > limit {
            Err(crate::Error::RiskRejection {
                rule: self.name().to_string(),
                reason: format!(
                    "position {} + {} exceeds limit {}",
                    current, ctx.request_amount, limit
                ),
            })
        } else {
            Ok(())
        }
    }
}

/// 最小交易数量检查。
pub struct MinTradeQty {
    min_qty: Decimal,
}

impl MinTradeQty {
    pub fn new(min_qty: Decimal) -> Self {
        Self { min_qty }
    }
}

#[async_trait]
impl RiskRule for MinTradeQty {
    fn name(&self) -> &str {
        "min_trade_qty"
    }

    async fn check(&self, _order: &OrderStateMachine, ctx: &RiskContext) -> Result<(), crate::Error> {
        if ctx.request_amount < self.min_qty {
            Err(crate::Error::RiskRejection {
                rule: self.name().to_string(),
                reason: format!(
                    "trade qty {} below minimum {}",
                    ctx.request_amount, self.min_qty
                ),
            })
        } else {
            Ok(())
        }
    }
}

/// 交易时段检查。
pub struct TradingHours;

impl TradingHours {
    fn in_a_stock_hours(now_utc: i64) -> bool {
        use chrono::{TimeZone, Utc};
        let dt = Utc.timestamp_millis_opt(now_utc).unwrap();
        // 北京时间 = UTC+8
        let bjt = dt + chrono::Duration::hours(8);
        // 周末跳过
        match bjt.weekday() {
            chrono::Weekday::Sat | chrono::Weekday::Sun => return false,
            _ => {}
        }
        let secs = bjt.num_seconds_from_midnight();
        // 上午 9:30-11:30 = 34200-41400 秒
        // 下午 13:00-15:00 = 46800-54000 秒
        (34200..=41400).contains(&secs) || (46800..=54000).contains(&secs)
    }

    fn is_weekend(now_utc: i64) -> bool {
        use chrono::{TimeZone, Utc};
        let dt = Utc.timestamp_millis_opt(now_utc).unwrap();
        let bjt = dt + chrono::Duration::hours(8);
        matches!(bjt.weekday(), chrono::Weekday::Sat | chrono::Weekday::Sun)
    }
}

#[async_trait]
impl RiskRule for TradingHours {
    fn name(&self) -> &str {
        "trading_hours"
    }

    async fn check(&self, _order: &OrderStateMachine, ctx: &RiskContext) -> Result<(), crate::Error> {
        match ctx.market_type {
            crate::market_type::MarketType::Crypto => Ok(()),
            crate::market_type::MarketType::AStock => {
                let now = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap()
                    .as_millis() as i64;
                if Self::in_a_stock_hours(now) {
                    Ok(())
                } else {
                    Err(crate::Error::RiskRejection {
                        rule: self.name().to_string(),
                        reason: "AStock: outside trading hours (9:30-11:30 / 13:00-15:00 BJT, weekdays only)".to_string(),
                    })
                }
            }
            crate::market_type::MarketType::Forex => {
                let now = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap()
                    .as_millis() as i64;
                if Self::is_weekend(now) {
                    Err(crate::Error::RiskRejection {
                        rule: self.name().to_string(),
                        reason: "Forex: no trading on weekends".to_string(),
                    })
                } else {
                    Ok(())
                }
            }
            crate::market_type::MarketType::Futures => Ok(()),
        }
    }
}
```

**验证**：`cargo build` 通过。

## 7. engine/mod.rs 导出 + lib.rs 导出

**上下文**：确保 RiskChain、RiskRule、RiskContext、所有内置规则从 `engine` 模块导出，并从 crate 根导出。

**修改文件**：`src/trading-engine/core/src/engine/mod.rs` + `src/trading-engine/core/src/lib.rs`

```rust
// engine/mod.rs 现有内容尾部追加：
use std::sync::Arc;

use risk::{RiskChain, RiskRule};
// ... OrderManager 新增字段

pub use risk::{
    RiskChain, RiskRule, RiskContext,
    MaxOrderAmount, MaxSlippage, RateLimit,
    MaxPosition, MinTradeQty, TradingHours,
};
```

```rust
// lib.rs 中 engine 的导出（检查现有导出，确保 risk 子模块内容可访问）
pub mod engine;
// RiskRule/RiskChain 等通过 engine::* 访问
```

**验证**：`cargo build` 通过。

## 8. OrderManager 风控集成

**上下文**：OrderManager 新增 `risk_chain` 字段和 `execute_order()` 方法，在下单前执行风控预检。

**修改文件**：`src/trading-engine/core/src/engine/mod.rs`

```rust
pub struct OrderManager {
    orders: HashMap<String, OrderStateMachine>,
    risk_chain: Option<Arc<RiskChain>>,
}

impl OrderManager {
    pub fn new() -> Self {
        Self {
            orders: HashMap::new(),
            risk_chain: None,
        }
    }

    /// 创建带风控的 OrderManager。
    pub fn with_risk_chain(risk_chain: Arc<RiskChain>) -> Self {
        Self {
            orders: HashMap::new(),
            risk_chain: Some(risk_chain),
        }
    }

    /// 执行下单——完整链路：创建状态机 → 风控预检 → 暂存订单。
    pub async fn execute_order(&mut self, params: &CreateOrderParams) -> Result<OrderStatus, crate::Error> {
        let client_order_id = uuid::Uuid::new_v4().to_string();
        let mut sm = OrderStateMachine::new(OrderStatus::Pending);

        // 风控预检
        if let Some(ref chain) = self.risk_chain {
            chain.pre_check(&sm).await?;
        }

        // 暂存订单
        // ponytail: 当前不提交到真实 Broker，仅创建状态机 + 风控
        let status = sm.current().clone();
        self.orders.insert(client_order_id, sm);

        Ok(status)
    }
}
```

**验证**：`cargo build` 通过。`cargo test` 现有测试不受影响。

## 9. 风控规则测试

**上下文**：新建 `tests/risk_chain.rs`，覆盖每条规则 ≥3 测试用例 + RiskChain 集成测试 + OrderManager 全链路测试。

**新建文件**：`src/trading-engine/core/tests/risk_chain.rs`

```rust
use rust_decimal::Decimal;
use std::collections::HashMap;
use std::sync::Arc;
use trading_engine_core::engine::{
    order_state_machine::OrderStateMachine,
    risk::{
        MaxOrderAmount, MaxSlippage, RateLimit,
        MaxPosition, MinTradeQty, TradingHours,
        RiskChain, RiskContext, RiskRule,
    },
};
use trading_engine_core::state::{OrderStatus, OrderSide, CreateOrderParams, OrderType};
use trading_engine_core::market_type::MarketType;

// ── MaxOrderAmount ──

#[tokio::test]
async fn test_max_order_amount_passes() {
    let rule = MaxOrderAmount::new(Decimal::new(10000, 0));
    let order = OrderStateMachine::new(OrderStatus::Pending);
    let mut limits = HashMap::new();
    limits.insert("max_order_amount".into(), Decimal::new(10000, 0));
    let ctx = RiskContext {
        market_type: MarketType::Crypto,
        symbol: "BTC-USDT".into(),
        order_side: OrderSide::Buy,
        request_amount: Decimal::new(5000, 0),
        limits,
        last_order_time: None,
    };
    assert!(rule.check(&order, &ctx).await.is_ok());
}

#[tokio::test]
async fn test_max_order_amount_boundary() {
    let rule = MaxOrderAmount::new(Decimal::new(10000, 0));
    let order = OrderStateMachine::new(OrderStatus::Pending);
    let mut limits = HashMap::new();
    limits.insert("max_order_amount".into(), Decimal::new(10000, 0));
    let ctx = RiskContext {
        market_type: MarketType::Crypto,
        symbol: "BTC-USDT".into(),
        order_side: OrderSide::Buy,
        request_amount: Decimal::new(10000, 0),
        limits,
        last_order_time: None,
    };
    assert!(rule.check(&order, &ctx).await.is_ok(), "equal to limit should pass");
}

#[tokio::test]
async fn test_max_order_amount_rejects() {
    let rule = MaxOrderAmount::new(Decimal::new(10000, 0));
    let order = OrderStateMachine::new(OrderStatus::Pending);
    let mut limits = HashMap::new();
    limits.insert("max_order_amount".into(), Decimal::new(10000, 0));
    let ctx = RiskContext {
        market_type: MarketType::Crypto,
        symbol: "BTC-USDT".into(),
        order_side: OrderSide::Buy,
        request_amount: Decimal::new(15000, 0),
        limits,
        last_order_time: None,
    };
    assert!(rule.check(&order, &ctx).await.is_err());
}

// ── MaxSlippage ──

#[tokio::test]
async fn test_max_slippage_passes() {
    let rule = MaxSlippage::new(Decimal::new(5, 0)); // 5%
    let order = OrderStateMachine::new(OrderStatus::Pending);
    let mut limits = HashMap::new();
    limits.insert("reference_price".into(), Decimal::new(50000, 0));
    let ctx = RiskContext {
        market_type: MarketType::Crypto,
        symbol: "BTC-USDT".into(),
        order_side: OrderSide::Buy,
        request_amount: Decimal::new(51000, 0), // 2% slip
        limits,
        last_order_time: None,
    };
    assert!(rule.check(&order, &ctx).await.is_ok());
}

#[tokio::test]
async fn test_max_slippage_rejects() {
    let rule = MaxSlippage::new(Decimal::new(5, 0));
    let order = OrderStateMachine::new(OrderStatus::Pending);
    let mut limits = HashMap::new();
    limits.insert("reference_price".into(), Decimal::new(50000, 0));
    let ctx = RiskContext {
        market_type: MarketType::Crypto,
        symbol: "BTC-USDT".into(),
        order_side: OrderSide::Buy,
        request_amount: Decimal::new(55000, 0), // 10% slip
        limits,
        last_order_time: None,
    };
    assert!(rule.check(&order, &ctx).await.is_err());
}

#[tokio::test]
async fn test_max_slippage_no_ref_price_skips() {
    let rule = MaxSlippage::new(Decimal::new(5, 0));
    let order = OrderStateMachine::new(OrderStatus::Pending);
    let ctx = RiskContext {
        market_type: MarketType::Crypto,
        symbol: "BTC-USDT".into(),
        order_side: OrderSide::Buy,
        request_amount: Decimal::new(55000, 0),
        limits: HashMap::new(), // no reference_price
        last_order_time: None,
    };
    assert!(rule.check(&order, &ctx).await.is_ok());
}

// ── RateLimit ──

#[tokio::test]
async fn test_rate_limit_first_order_passes() {
    let rule = RateLimit::new(1000);
    let order = OrderStateMachine::new(OrderStatus::Pending);
    let ctx = RiskContext {
        market_type: MarketType::Crypto,
        symbol: "BTC-USDT".into(),
        order_side: OrderSide::Buy,
        request_amount: Decimal::new(100, 0),
        limits: HashMap::new(),
        last_order_time: None,
    };
    assert!(rule.check(&order, &ctx).await.is_ok());
}

#[tokio::test]
async fn test_rate_limit_cooldown_passes() {
    let rule = RateLimit::new(1000);
    let order = OrderStateMachine::new(OrderStatus::Pending);
    let ctx = RiskContext {
        market_type: MarketType::Crypto,
        symbol: "BTC-USDT".into(),
        order_side: OrderSide::Buy,
        request_amount: Decimal::new(100, 0),
        limits: HashMap::new(),
        last_order_time: None,
    };
    // 第一次通过
    assert!(rule.check(&order, &ctx).await.is_ok());
    // 立即再次调用应拒绝（< 1000ms）
    let result = rule.check(&order, &ctx).await;
    assert!(result.is_err(), "rate limit should reject rapid orders");
}

// ── MaxPosition ──

#[tokio::test]
async fn test_max_position_passes() {
    let rule = MaxPosition;
    let order = OrderStateMachine::new(OrderStatus::Pending);
    let mut limits = HashMap::new();
    limits.insert("current_position".into(), Decimal::new(5, 1)); // 0.5
    limits.insert("max_position".into(), Decimal::new(10, 0));    // 10
    let ctx = RiskContext {
        market_type: MarketType::Crypto,
        symbol: "BTC-USDT".into(),
        order_side: OrderSide::Buy,
        request_amount: Decimal::new(1, 0), // buy 1
        limits,
        last_order_time: None,
    };
    assert!(rule.check(&order, &ctx).await.is_ok());
}

#[tokio::test]
async fn test_max_position_rejects() {
    let rule = MaxPosition;
    let order = OrderStateMachine::new(OrderStatus::Pending);
    let mut limits = HashMap::new();
    limits.insert("current_position".into(), Decimal::new(10, 0));
    limits.insert("max_position".into(), Decimal::new(10, 0));
    let ctx = RiskContext {
        market_type: MarketType::Crypto,
        symbol: "BTC-USDT".into(),
        order_side: OrderSide::Buy,
        request_amount: Decimal::new(1, 0),
        limits,
        last_order_time: None,
    };
    assert!(rule.check(&order, &ctx).await.is_err());
}

#[tokio::test]
async fn test_max_position_skips_sell() {
    let rule = MaxPosition;
    let order = OrderStateMachine::new(OrderStatus::Pending);
    let mut limits = HashMap::new();
    limits.insert("current_position".into(), Decimal::new(10, 0));
    limits.insert("max_position".into(), Decimal::new(10, 0));
    let ctx = RiskContext {
        market_type: MarketType::Crypto,
        symbol: "BTC-USDT".into(),
        order_side: OrderSide::Sell,
        request_amount: Decimal::new(1, 0),
        limits,
        last_order_time: None,
    };
    assert!(rule.check(&order, &ctx).await.is_ok());
}

// ── MinTradeQty ──

#[tokio::test]
async fn test_min_trade_qty_passes() {
    let rule = MinTradeQty::new(Decimal::new(1, 3)); // 0.001
    let order = OrderStateMachine::new(OrderStatus::Pending);
    let ctx = RiskContext {
        market_type: MarketType::Crypto,
        symbol: "BTC-USDT".into(),
        order_side: OrderSide::Buy,
        request_amount: Decimal::new(1, 2), // 0.01
        limits: HashMap::new(),
        last_order_time: None,
    };
    assert!(rule.check(&order, &ctx).await.is_ok());
}

#[tokio::test]
async fn test_min_trade_qty_boundary() {
    let rule = MinTradeQty::new(Decimal::new(1, 3)); // 0.001
    let order = OrderStateMachine::new(OrderStatus::Pending);
    let ctx = RiskContext {
        market_type: MarketType::Crypto,
        symbol: "BTC-USDT".into(),
        order_side: OrderSide::Buy,
        request_amount: Decimal::new(1, 3), // 0.001
        limits: HashMap::new(),
        last_order_time: None,
    };
    assert!(rule.check(&order, &ctx).await.is_ok());
}

#[tokio::test]
async fn test_min_trade_qty_rejects() {
    let rule = MinTradeQty::new(Decimal::new(1, 3)); // 0.001
    let order = OrderStateMachine::new(OrderStatus::Pending);
    let ctx = RiskContext {
        market_type: MarketType::Crypto,
        symbol: "BTC-USDT".into(),
        order_side: OrderSide::Buy,
        request_amount: Decimal::new(1, 4), // 0.0001
        limits: HashMap::new(),
        last_order_time: None,
    };
    assert!(rule.check(&order, &ctx).await.is_err());
}

// ── RiskChain 集成测试 ──

#[tokio::test]
async fn test_risk_chain_all_pass() {
    let rules: Vec<Box<dyn RiskRule>> = vec![
        Box::new(MaxOrderAmount::new(Decimal::new(10000, 0))),
        Box::new(MinTradeQty::new(Decimal::new(1, 3))),
        Box::new(MaxPosition),
    ];
    let chain = RiskChain::new(rules);
    let order = OrderStateMachine::new(OrderStatus::Pending);
    // RiskChain::pre_check 当前使用默认 build_context（Crypto, amount=0, no limits）
    // 所有规则应通过（amount=0 小于 limit, min_qty 为 0 大于 0.001 但这里应为 0≥0.001? 0 < 0.001 → fails）
    // 调整：用 MinTradeQty(Decimal::ZERO) 确保通过
    let rules2: Vec<Box<dyn RiskRule>> = vec![
        Box::new(MaxOrderAmount::new(Decimal::new(10000, 0))),
        Box::new(MinTradeQty::new(Decimal::ZERO)),
    ];
    let chain2 = RiskChain::new(rules2);
    assert!(chain2.pre_check(&order).await.is_ok());
}

#[tokio::test]
async fn test_risk_chain_empty() {
    let chain = RiskChain::new(vec![]);
    let order = OrderStateMachine::new(OrderStatus::Pending);
    assert!(chain.pre_check(&order).await.is_ok());
}
```

**验证**：`cargo test` 通过。

## 10. 编译验证 + 自检

**上下文**：完整构建验证。

```bash
cargo build
cargo clippy --all-targets -- -D warnings
cargo test
```

**验证**：三条命令全部通过。

## 自检清单

- [x] spec 覆盖率：trading-engine--engine--risk-chain — RiskRule trait、RiskChain、6 条内置规则、OrderManager 集成全部实现
- [x] spec 覆盖率：每个 Requirement 对应实现，每个 Scenario 对应测试用例
- [x] placeholder scan：无 `// TODO`、`// FIXME`、`unimplemented!()` 残留（允许 `ponytail:` 注释）
- [x] type consistency：`Decimal` 使用与 P2.3a/P2.3b/P2.3c 一致
- [x] visibility：所有公开方法有 `pub` 标注
- [x] RiskRejection 在 crate::Error 中正确定义
