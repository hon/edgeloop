pub mod order_state_machine;
pub mod risk;

use std::collections::HashMap;
use uuid::Uuid;
use order_state_machine::{OrderEvent, OrderStateMachine};
use crate::state::{OrderStatus, CreateOrderParams};

/// 订单管理器。
///
/// 持有多个订单的状态机实例，负责下单编排、状态更新、订单查询。
pub struct OrderManager {
    orders: HashMap<String, OrderStateMachine>,
}

impl OrderManager {
    pub fn new() -> Self {
        Self {
            orders: HashMap::new(),
        }
    }

    /// 创建新订单，返回 client_order_id（UUID v4）。
    pub fn submit_order(&mut self, _params: &CreateOrderParams) -> String {
        let client_order_id = Uuid::new_v4().to_string();
        let sm = OrderStateMachine::new(OrderStatus::Pending);
        self.orders.insert(client_order_id.clone(), sm);
        client_order_id
    }

    /// 查询订单状态。
    pub fn get_order(&self, client_order_id: &str) -> Option<&OrderStatus> {
        self.orders.get(client_order_id).map(|sm| sm.current())
    }

    /// 返回所有活跃（非终态）订单的 (client_order_id, 当前状态)。
    pub fn active_orders(&self) -> Vec<(&str, &OrderStatus)> {
        self.orders
            .iter()
            .filter(|(_, sm)| !sm.is_terminal())
            .map(|(id, sm)| (id.as_str(), sm.current()))
            .collect()
    }

    fn apply_event(
        &mut self,
        client_order_id: &str,
        event: OrderEvent,
    ) -> Result<OrderStatus, crate::Error> {
        self.orders
            .get_mut(client_order_id)
            .ok_or_else(|| {
                crate::Error::StateMachine(format!("order not found: {}", client_order_id))
            })
            .and_then(|sm| sm.transition(event))
    }

    /// 更新成交。
    pub fn update_fill(
        &mut self,
        client_order_id: &str,
        filled_qty: rust_decimal::Decimal,
        avg_price: rust_decimal::Decimal,
    ) -> Result<OrderStatus, crate::Error> {
        self.apply_event(client_order_id, OrderEvent::Fill { filled_qty, avg_price })
    }

    /// 更新部分成交。
    pub fn update_partial_fill(
        &mut self,
        client_order_id: &str,
        filled_qty: rust_decimal::Decimal,
        remaining_qty: rust_decimal::Decimal,
    ) -> Result<OrderStatus, crate::Error> {
        self.apply_event(
            client_order_id,
            OrderEvent::PartialFill {
                filled_qty,
                remaining_qty,
            },
        )
    }

    /// 撤单。
    pub fn cancel_order(&mut self, client_order_id: &str) -> Result<OrderStatus, crate::Error> {
        self.apply_event(client_order_id, OrderEvent::Cancel)
    }

    /// 拒绝订单。
    pub fn reject_order(
        &mut self,
        client_order_id: &str,
        reason: String,
        exchange_code: Option<String>,
    ) -> Result<OrderStatus, crate::Error> {
        self.apply_event(
            client_order_id,
            OrderEvent::Reject {
                reason,
                exchange_code,
            },
        )
    }

    /// 标记订单过期。
    pub fn expire_order(&mut self, client_order_id: &str) -> Result<OrderStatus, crate::Error> {
        self.apply_event(client_order_id, OrderEvent::Expire)
    }
}

impl Default for OrderManager {
    fn default() -> Self {
        Self::new()
    }
}
