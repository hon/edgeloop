use crate::state::{OrderStatus, OrderStatusKind};
use rust_decimal::Decimal;

/// 状态机输入事件。
#[derive(Debug, Clone)]
pub enum OrderEvent {
    /// 提交到交易所，获得 exchange_order_id
    Submit {
        exchange_order_id: String,
    },
    /// 被交易所拒绝
    Reject {
        reason: String,
        exchange_code: Option<String>,
    },
    /// 全量成交（或部分成交后的剩余成交）
    Fill {
        filled_qty: Decimal,
        avg_price: Decimal,
    },
    /// 部分成交（非终态，后续可继续成交）
    PartialFill {
        filled_qty: Decimal,
        remaining_qty: Decimal,
    },
    /// 主动撤单
    Cancel,
    /// 过期（OrderManager 超时检测触发）
    Expire,
}

/// 订单状态机。
///
/// 纯状态机结构体，无 IO，编译期保证状态转换合法性。
/// 所有合法转换路径见 `transition()` 显式 match 分支。
#[derive(Debug, Clone)]
pub struct OrderStateMachine {
    current: OrderStatus,
}

impl OrderStateMachine {
    /// 创建状态机实例，从指定初始状态开始。
    pub fn new(initial: OrderStatus) -> Self {
        Self { current: initial }
    }

    /// 返回当前状态的引用。
    pub fn current(&self) -> &OrderStatus {
        &self.current
    }

    /// 判断当前是否为终态（Filled / Rejected / Cancelled / Expired）。
    ///
    /// 终态订单不再接受任何状态转换。
    pub fn is_terminal(&self) -> bool {
        matches!(
            self.current.kind(),
            OrderStatusKind::Filled
                | OrderStatusKind::Rejected
                | OrderStatusKind::Cancelled
                | OrderStatusKind::Expired
        )
    }

    /// 执行状态转换。
    ///
    /// 合法转换路径：
    /// - Pending → Submitted / Rejected
    /// - Submitted → Filled / PartialFill / Cancelled / Expired
    /// - PartialFill → Filled / Cancelled
    ///
    /// 非法转换返回 `Err(Error::StateMachine(...))`。
    pub fn transition(&mut self, event: OrderEvent) -> Result<OrderStatus, crate::Error> {
        use OrderEvent::*;

        let new_state = match (&self.current, event) {
            // ── Pending ──
            (OrderStatus::Pending, Submit { exchange_order_id }) => {
                OrderStatus::Submitted { exchange_order_id }
            }
            (OrderStatus::Pending, Reject { reason, exchange_code }) => {
                OrderStatus::Rejected { reason, exchange_code }
            }

            // ── Submitted ──
            (OrderStatus::Submitted { .. }, Fill { filled_qty, avg_price }) => {
                OrderStatus::Filled { filled_qty, avg_price }
            }
            (OrderStatus::Submitted { .. }, PartialFill { filled_qty, remaining_qty }) => {
                OrderStatus::PartialFill { filled_qty, remaining_qty }
            }
            (OrderStatus::Submitted { .. }, Cancel) => OrderStatus::Cancelled,
            (OrderStatus::Submitted { .. }, Expire) => OrderStatus::Expired,

            // ── PartialFill ──
            (OrderStatus::PartialFill { .. }, Fill { filled_qty, avg_price }) => {
                OrderStatus::Filled { filled_qty, avg_price }
            }
            (OrderStatus::PartialFill { .. }, Cancel) => OrderStatus::Cancelled,

            // ── 非法转换（兜底） ──
            (current, event) => {
                return Err(crate::Error::StateMachine(format!(
                    "invalid transition from {:?} via {:?}",
                    current.kind(),
                    std::mem::discriminant(&event)
                )));
            }
        };
        self.current = new_state;
        Ok(self.current.clone())
    }
}

impl From<OrderStatus> for OrderStateMachine {
    fn from(status: OrderStatus) -> Self {
        Self::new(status)
    }
}

// ---------------------------------------------------------------------------
// 单元测试
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use rust_decimal_macros::dec;

    /// 辅助函数：为每个 OrderStatus 变体构造一个实例。
    fn sample_status(kind: OrderStatusKind) -> OrderStatus {
        match kind {
            OrderStatusKind::Pending => OrderStatus::Pending,
            OrderStatusKind::Submitted => OrderStatus::Submitted { exchange_order_id: "ex1".into() },
            OrderStatusKind::PartialFill => OrderStatus::PartialFill { filled_qty: dec!(1), remaining_qty: dec!(1) },
            OrderStatusKind::Filled => OrderStatus::Filled { filled_qty: dec!(2), avg_price: dec!(100) },
            OrderStatusKind::Rejected => OrderStatus::Rejected { reason: "bad".into(), exchange_code: None },
            OrderStatusKind::Cancelled => OrderStatus::Cancelled,
            OrderStatusKind::Expired => OrderStatus::Expired,
        }
    }

    /// 辅助函数：为每个 Event 变体构造一个实例。
    fn sample_event(kind: &OrderEvent) -> OrderEvent {
        match kind {
            OrderEvent::Submit { .. } => OrderEvent::Submit { exchange_order_id: "ex1".into() },
            OrderEvent::Reject { .. } => OrderEvent::Reject { reason: "test".into(), exchange_code: None },
            OrderEvent::Fill { .. } => OrderEvent::Fill { filled_qty: dec!(2), avg_price: dec!(100) },
            OrderEvent::PartialFill { .. } => OrderEvent::PartialFill { filled_qty: dec!(1), remaining_qty: dec!(1) },
            OrderEvent::Cancel => OrderEvent::Cancel,
            OrderEvent::Expire => OrderEvent::Expire,
        }
    }

    /// 判定 (start_state, event) 是否为合法转换。
    fn is_legal(kind: OrderStatusKind, event: &OrderEvent) -> bool {
        matches!((kind, event),
            (OrderStatusKind::Pending, OrderEvent::Submit { .. })
            | (OrderStatusKind::Pending, OrderEvent::Reject { .. })
            | (OrderStatusKind::Submitted, OrderEvent::Fill { .. })
            | (OrderStatusKind::Submitted, OrderEvent::PartialFill { .. })
            | (OrderStatusKind::Submitted, OrderEvent::Cancel)
            | (OrderStatusKind::Submitted, OrderEvent::Expire)
            | (OrderStatusKind::PartialFill, OrderEvent::Fill { .. })
            | (OrderStatusKind::PartialFill, OrderEvent::Cancel)
        )
    }

    /// 全量转换矩阵测试：7 种状态 × 6 种事件 = 42 种组合。
    #[test]
    fn transition_matrix_exhaustive() {
        let events = [
            OrderEvent::Submit { exchange_order_id: "".into() },
            OrderEvent::Reject { reason: "".into(), exchange_code: None },
            OrderEvent::Fill { filled_qty: dec!(0), avg_price: dec!(0) },
            OrderEvent::PartialFill { filled_qty: dec!(0), remaining_qty: dec!(0) },
            OrderEvent::Cancel,
            OrderEvent::Expire,
        ];
        let states = [
            OrderStatusKind::Pending,
            OrderStatusKind::Submitted,
            OrderStatusKind::PartialFill,
            OrderStatusKind::Filled,
            OrderStatusKind::Rejected,
            OrderStatusKind::Cancelled,
            OrderStatusKind::Expired,
        ];

        for &start_kind in &states {
            for event in &events {
                let start = sample_status(start_kind);
                let mut sm = OrderStateMachine::new(start);
                let result = sm.transition(event.clone());

                if is_legal(start_kind, event) {
                    assert!(result.is_ok(), "legal transition should succeed: {:?} + {:?}", start_kind, event);
                } else {
                    assert!(result.is_err(), "illegal transition should fail: {:?} + {:?}", start_kind, event);
                }
            }
        }
    }

    /// 验证合法转换后的目标状态正确。
    #[test]
    fn transition_pending_to_submitted() {
        let mut sm = OrderStateMachine::new(OrderStatus::Pending);
        let result = sm.transition(OrderEvent::Submit { exchange_order_id: "ex-123".into() });
        assert!(result.is_ok());
        assert_eq!(result.unwrap().kind(), OrderStatusKind::Submitted);
    }

    #[test]
    fn transition_pending_to_rejected() {
        let mut sm = OrderStateMachine::new(OrderStatus::Pending);
        let result = sm.transition(OrderEvent::Reject { reason: "risk".into(), exchange_code: None });
        assert!(result.is_ok());
        assert_eq!(result.unwrap().kind(), OrderStatusKind::Rejected);
    }

    #[test]
    fn transition_submitted_to_filled() {
        let mut sm = OrderStateMachine::new(OrderStatus::Submitted { exchange_order_id: "ex-1".into() });
        let result = sm.transition(OrderEvent::Fill { filled_qty: dec!(10), avg_price: dec!(5000) });
        assert!(result.is_ok());
        assert_eq!(result.unwrap().kind(), OrderStatusKind::Filled);
    }

    #[test]
    fn transition_submitted_to_partial_fill() {
        let mut sm = OrderStateMachine::new(OrderStatus::Submitted { exchange_order_id: "ex-1".into() });
        let result = sm.transition(OrderEvent::PartialFill { filled_qty: dec!(3), remaining_qty: dec!(7) });
        assert!(result.is_ok());
        assert_eq!(result.unwrap().kind(), OrderStatusKind::PartialFill);
    }

    #[test]
    fn transition_submitted_to_cancelled() {
        let mut sm = OrderStateMachine::new(OrderStatus::Submitted { exchange_order_id: "ex-1".into() });
        let result = sm.transition(OrderEvent::Cancel);
        assert!(result.is_ok());
        assert_eq!(result.unwrap().kind(), OrderStatusKind::Cancelled);
    }

    #[test]
    fn transition_submitted_to_expired() {
        let mut sm = OrderStateMachine::new(OrderStatus::Submitted { exchange_order_id: "ex-1".into() });
        let result = sm.transition(OrderEvent::Expire);
        assert!(result.is_ok());
        assert_eq!(result.unwrap().kind(), OrderStatusKind::Expired);
    }

    #[test]
    fn transition_partial_fill_to_filled() {
        let mut sm = OrderStateMachine::new(OrderStatus::PartialFill { filled_qty: dec!(3), remaining_qty: dec!(7) });
        let result = sm.transition(OrderEvent::Fill { filled_qty: dec!(10), avg_price: dec!(5000) });
        assert!(result.is_ok());
        assert_eq!(result.unwrap().kind(), OrderStatusKind::Filled);
    }

    #[test]
    fn transition_partial_fill_to_cancelled() {
        let mut sm = OrderStateMachine::new(OrderStatus::PartialFill { filled_qty: dec!(3), remaining_qty: dec!(7) });
        let result = sm.transition(OrderEvent::Cancel);
        assert!(result.is_ok());
        assert_eq!(result.unwrap().kind(), OrderStatusKind::Cancelled);
    }

    /// 验证 is_terminal 对每种状态正确。
    #[test]
    fn is_terminal_correct_for_each_state() {
        assert!(!OrderStateMachine::new(OrderStatus::Pending).is_terminal());
        assert!(!OrderStateMachine::new(OrderStatus::Submitted { exchange_order_id: "".into() }).is_terminal());
        assert!(!OrderStateMachine::new(OrderStatus::PartialFill { filled_qty: dec!(0), remaining_qty: dec!(0) }).is_terminal());
        assert!(OrderStateMachine::new(OrderStatus::Filled { filled_qty: dec!(0), avg_price: dec!(0) }).is_terminal());
        assert!(OrderStateMachine::new(OrderStatus::Rejected { reason: "".into(), exchange_code: None }).is_terminal());
        assert!(OrderStateMachine::new(OrderStatus::Cancelled).is_terminal());
        assert!(OrderStateMachine::new(OrderStatus::Expired).is_terminal());
    }

    /// new() 和 current() 基础验证。
    #[test]
    fn new_and_current() {
        let sm = OrderStateMachine::new(OrderStatus::Pending);
        assert_eq!(sm.current().kind(), OrderStatusKind::Pending);
    }

    /// From<OrderStatus> 实现验证。
    #[test]
    fn from_order_status() {
        let sm: OrderStateMachine = OrderStatus::Pending.into();
        assert_eq!(sm.current().kind(), OrderStatusKind::Pending);
    }

    /// 验证 error 消息中包含状态和事件信息。
    #[test]
    fn transition_error_message() {
        let mut sm = OrderStateMachine::new(OrderStatus::Pending);
        let result = sm.transition(OrderEvent::Expire);
        assert!(result.is_err());
        let err = result.unwrap_err().to_string();
        assert!(err.contains("Pending"), "error should mention current state");
    }
}
