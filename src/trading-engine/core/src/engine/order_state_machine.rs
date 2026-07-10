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
