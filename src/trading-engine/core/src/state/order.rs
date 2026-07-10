use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

// ---------------------------------------------------------------------------
// OrderSide
// ---------------------------------------------------------------------------

/// 买卖方向。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum OrderSide {
    Buy,
    Sell,
}

// ---------------------------------------------------------------------------
// OrderType
// ---------------------------------------------------------------------------

/// 订单类型。
///
/// 各交易所通过 `BrokerCapabilities::supported_order_types` 声明支持哪些子集。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum OrderType {
    Market,
    Limit,
    StopMarket,
    StopLimit,
}

// ---------------------------------------------------------------------------
// OrderStatus / OrderStatusKind
// ---------------------------------------------------------------------------

/// 所有市场的标准订单状态。
///
/// 各 Broker Adapter 负责将交易所原始状态映射为此枚举。
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum OrderStatus {
    /// 风控预检中，尚未到达交易所
    Pending,
    /// 已提交至交易所
    Submitted {
        exchange_order_id: String,
    },
    /// 部分成交
    PartialFill {
        filled_qty: Decimal,
        remaining_qty: Decimal,
    },
    /// 全部成交
    Filled {
        filled_qty: Decimal,
        avg_price: Decimal,
    },
    /// 被交易所拒绝
    Rejected {
        reason: String,
        exchange_code: Option<String>,
    },
    /// 已撤销
    Cancelled,
    /// 过期
    Expired,
}

/// `OrderStatus` 变体的判别枚举，用于状态转换前置条件检查。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OrderStatusKind {
    Pending,
    Submitted,
    PartialFill,
    Filled,
    Rejected,
    Cancelled,
    Expired,
}

impl OrderStatus {
    /// 是否为终态（Filled / Rejected / Cancelled / Expired）。
    pub fn is_terminal(&self) -> bool {
        matches!(
            self.kind(),
            OrderStatusKind::Filled
                | OrderStatusKind::Rejected
                | OrderStatusKind::Cancelled
                | OrderStatusKind::Expired
        )
    }

    /// 返回当前状态的判别枚举值。
    pub fn kind(&self) -> OrderStatusKind {
        match self {
            OrderStatus::Pending => OrderStatusKind::Pending,
            OrderStatus::Submitted { .. } => OrderStatusKind::Submitted,
            OrderStatus::PartialFill { .. } => OrderStatusKind::PartialFill,
            OrderStatus::Filled { .. } => OrderStatusKind::Filled,
            OrderStatus::Rejected { .. } => OrderStatusKind::Rejected,
            OrderStatus::Cancelled => OrderStatusKind::Cancelled,
            OrderStatus::Expired => OrderStatusKind::Expired,
        }
    }
}

// ---------------------------------------------------------------------------
// CreateOrderParams
// ---------------------------------------------------------------------------

/// 下单参数。
///
/// 市场特有字段走 `options`，不在接口层拍平所有差异。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateOrderParams {
    /// 标的 ID（如 "BTC-USDT-SWAP" / "600519" / "EUR/USD"）
    pub symbol: String,
    /// 买卖方向
    pub side: OrderSide,
    /// 订单类型
    pub order_type: OrderType,
    /// 数量
    pub quantity: Decimal,
    /// 价格（市价单传 None）
    pub price: Option<Decimal>,
    /// 客户端幂等键（由 OrderManager 生成，全局唯一）
    pub client_order_id: String,
    /// 市场特有参数（如杠杆、timeInForce、质押券等）
    pub options: HashMap<String, serde_json::Value>,
}

// ---------------------------------------------------------------------------
// 单元测试
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use rust_decimal_macros::dec;

    #[test]
    fn kind_pending() {
        assert_eq!(OrderStatus::Pending.kind(), OrderStatusKind::Pending);
    }

    #[test]
    fn kind_submitted() {
        let s = OrderStatus::Submitted { exchange_order_id: "x".into() };
        assert_eq!(s.kind(), OrderStatusKind::Submitted);
    }

    #[test]
    fn kind_partial_fill() {
        let s = OrderStatus::PartialFill { filled_qty: dec!(0), remaining_qty: dec!(0) };
        assert_eq!(s.kind(), OrderStatusKind::PartialFill);
    }

    #[test]
    fn kind_filled() {
        let s = OrderStatus::Filled { filled_qty: dec!(0), avg_price: dec!(0) };
        assert_eq!(s.kind(), OrderStatusKind::Filled);
    }

    #[test]
    fn kind_rejected() {
        let s = OrderStatus::Rejected { reason: "".into(), exchange_code: None };
        assert_eq!(s.kind(), OrderStatusKind::Rejected);
    }

    #[test]
    fn kind_cancelled() {
        assert_eq!(OrderStatus::Cancelled.kind(), OrderStatusKind::Cancelled);
    }

    #[test]
    fn kind_expired() {
        assert_eq!(OrderStatus::Expired.kind(), OrderStatusKind::Expired);
    }

    #[test]
    fn is_terminal_false_for_non_terminal() {
        assert!(!OrderStatus::Pending.is_terminal());
        assert!(!OrderStatus::Submitted { exchange_order_id: "".into() }.is_terminal());
        assert!(!OrderStatus::PartialFill { filled_qty: dec!(0), remaining_qty: dec!(0) }.is_terminal());
    }

    #[test]
    fn is_terminal_true_for_terminal() {
        assert!(OrderStatus::Filled { filled_qty: dec!(0), avg_price: dec!(0) }.is_terminal());
        assert!(OrderStatus::Rejected { reason: "".into(), exchange_code: None }.is_terminal());
        assert!(OrderStatus::Cancelled.is_terminal());
        assert!(OrderStatus::Expired.is_terminal());
    }

    #[test]
    fn create_order_params_defaults() {
        let params = CreateOrderParams {
            symbol: "BTC-USDT".into(),
            side: OrderSide::Buy,
            order_type: OrderType::Market,
            quantity: dec!(1),
            price: None,
            client_order_id: uuid::Uuid::new_v4().to_string(),
            options: HashMap::new(),
        };
        assert_eq!(params.symbol, "BTC-USDT");
    }
}
