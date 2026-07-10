/// 风控检查链。
///
/// 定义 `RiskRule` trait、`RiskContext` 上下文、`RiskChain` 编排器及 6 条内置风控规则。
/// 每条下单请求在到达 Broker 前经过 `RiskChain::pre_check()` 逐条校验。
///
/// ## 内置规则
///
/// | 规则 | 检查项 |
/// |------|--------|
/// | `MaxOrderAmount` | 单笔订单金额上限 |
/// | `MaxSlippage` | 限价单价格偏离度 |
/// | `RateLimit` | 下单频率 |
/// | `MaxPosition` | 标的持仓上限 |
/// | `MinTradeQty` | 最小交易数量 |
/// | `TradingHours` | 交易时段 |
use async_trait::async_trait;
use rust_decimal::Decimal;
use std::collections::HashMap;
use std::sync::atomic::{AtomicI64, Ordering};

use super::order_state_machine::OrderStateMachine;
use crate::market_type::MarketType;
use crate::state::OrderSide;

// ---------------------------------------------------------------------------
// RiskContext
// ---------------------------------------------------------------------------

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
    /// 风控限值配置（max_order_amount、max_position、min_trade_qty、reference_price 等）
    pub limits: HashMap<String, Decimal>,
    /// 上次下单 Unix 毫秒时间戳
    pub last_order_time: Option<i64>,
}

// ---------------------------------------------------------------------------
// RiskRule trait
// ---------------------------------------------------------------------------

/// 风控规则接口。
///
/// 每条规则实现 `check()` 方法，接收订单状态机和风控上下文，
/// 检查通过返回 `Ok(())`，拒绝返回 `Err(Error::RiskRejection { ... })`。
#[async_trait]
pub trait RiskRule: Send + Sync {
    /// 规则唯一名称。
    fn name(&self) -> &str;

    /// 执行风控检查。
    async fn check(&self, order: &OrderStateMachine, ctx: &RiskContext) -> Result<(), crate::Error>;
}

// ---------------------------------------------------------------------------
// RiskChain
// ---------------------------------------------------------------------------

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
    #[tracing::instrument(skip(self, order), fields(rule_count = self.rules.len()))]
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
    /// ponytail: 当前从少量运行时信息构建，返回大部分默认值。
    /// 生产环境应从 OrderManager 传入真实的 limits（来自 config/markets.json 和 BrokerCapabilities）。
    async fn build_context(&self, order: &OrderStateMachine) -> RiskContext {
        // ponytail: 仅填充基本字段，后续由 OrderManager::execute_order() 构建完整的 RiskContext
        let _ = order;
        RiskContext {
            market_type: MarketType::Crypto,
            symbol: String::new(),
            order_side: OrderSide::Buy,
            request_amount: Decimal::ZERO,
            limits: HashMap::new(),
            last_order_time: None,
        }
    }
}

// ---------------------------------------------------------------------------
// 内置风控规则
// ---------------------------------------------------------------------------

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

    async fn check(&self, _order: &OrderStateMachine, ctx: &RiskContext) -> Result<(), crate::Error> {
        let ref_price = match ctx.limits.get("reference_price") {
            Some(p) if *p > Decimal::ZERO => *p,
            _ => return Ok(()), // 无参考价时跳过
        };

        // ponytail: 用 request_amount 作为隐含价格，实际应由 OrderManager 传入真实价格
        let implied_price = ctx.request_amount;
        if implied_price <= Decimal::ZERO {
            return Ok(());
        }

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

/// 下单频率限制。
///
/// 通过 `AtomicI64` 内部维护上次下单时间，跨 `check()` 调用持久化。
pub struct RateLimit {
    min_interval_ms: i64,
    last_order_time: AtomicI64,
}

impl RateLimit {
    pub fn new(min_interval_ms: i64) -> Self {
        Self {
            min_interval_ms,
            last_order_time: AtomicI64::new(0),
        }
    }
}

#[async_trait]
impl RiskRule for RateLimit {
    fn name(&self) -> &str {
        "rate_limit"
    }

    async fn check(&self, _order: &OrderStateMachine, _ctx: &RiskContext) -> Result<(), crate::Error> {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as i64;

        let last = self.last_order_time.load(Ordering::Relaxed);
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

        self.last_order_time.store(now, Ordering::Release);
        Ok(())
    }
}

/// 持仓上限检查（Buy 方向检查，Sell 跳过）。
pub struct MaxPosition;

#[async_trait]
impl RiskRule for MaxPosition {
    fn name(&self) -> &str {
        "max_position"
    }

    async fn check(&self, _order: &OrderStateMachine, ctx: &RiskContext) -> Result<(), crate::Error> {
        // Sell 方向不检查（减少持仓不会超过上限）
        if ctx.order_side == OrderSide::Sell {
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
    /// A 股交易时段：工作日 9:30-11:30 / 13:00-15:00（北京时间）。
    ///
    /// ponytail: 不检查节假日，后续通过 `trading_hours_override` 配置补充。
    fn in_a_stock_hours(now_utc: i64) -> bool {
        use chrono::{Datelike, TimeZone, Timelike, Utc};
        let dt = Utc.timestamp_millis_opt(now_utc).unwrap();
        let bjt = dt + chrono::Duration::hours(8);
        match bjt.weekday() {
            chrono::Weekday::Sat | chrono::Weekday::Sun => return false,
            _ => {}
        }
        let secs = bjt.num_seconds_from_midnight();
        (34200..=41400).contains(&secs) || (46800..=54000).contains(&secs)
    }

    fn is_weekend(now_utc: i64) -> bool {
        use chrono::{Datelike, TimeZone, Utc};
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
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as i64;

        match ctx.market_type {
            MarketType::Crypto => Ok(()),
            MarketType::AStock => {
                if Self::in_a_stock_hours(now) {
                    Ok(())
                } else {
                    Err(crate::Error::RiskRejection {
                        rule: self.name().to_string(),
                        reason: "AStock: outside trading hours (9:30-11:30 / 13:00-15:00 BJT, weekdays only)".to_string(),
                    })
                }
            }
            MarketType::Forex => {
                if Self::is_weekend(now) {
                    Err(crate::Error::RiskRejection {
                        rule: self.name().to_string(),
                        reason: "Forex: no trading on weekends".to_string(),
                    })
                } else {
                    Ok(())
                }
            }
            MarketType::Futures => Ok(()),
        }
    }
}
