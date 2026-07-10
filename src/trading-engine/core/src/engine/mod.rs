pub mod order_state_machine;
pub mod risk;

use std::collections::HashMap;
use std::sync::Arc;
use uuid::Uuid;
use order_state_machine::{OrderEvent, OrderStateMachine};
use risk::RiskChain;
use crate::pg::{IdempotencyStore, PgOrderStore};
use crate::state::{OrderStatus, CreateOrderParams};

/// 订单管理器。
///
/// 持有多个订单的状态机实例，负责下单编排、风控预检、状态更新、订单查询。
/// 可选集成 PostgreSQL 持久化（通过 `with_pg()` 启用），提供幂等保护和崩溃恢复。
pub struct OrderManager {
    orders: HashMap<String, OrderStateMachine>,
    risk_chain: Option<Arc<RiskChain>>,
    pg: Option<sqlx::PgPool>,
}

impl OrderManager {
    /// 创建纯内存的 OrderManager（无持久化）。
    pub fn new() -> Self {
        Self {
            orders: HashMap::new(),
            risk_chain: None,
            pg: None,
        }
    }

    /// 创建带风控的 OrderManager（无持久化）。
    pub fn with_risk_chain(risk_chain: Arc<RiskChain>) -> Self {
        Self {
            orders: HashMap::new(),
            risk_chain: Some(risk_chain),
            pg: None,
        }
    }

    /// 创建带风控 + PG 持久化的 OrderManager。
    pub fn with_pg(pool: sqlx::PgPool, risk_chain: Arc<RiskChain>) -> Self {
        Self {
            orders: HashMap::new(),
            risk_chain: Some(risk_chain),
            pg: Some(pool),
        }
    }

    /// 返回 PgPool 引用（如未配置持久化则返回 None）。
    pub fn pool(&self) -> Option<&sqlx::PgPool> {
        self.pg.as_ref()
    }

    /// 执行下单——完整链路：幂等检查 → 创建状态机 → 风控预检 → 持久化 → 暂存。
    ///
    /// 若配置了 `risk_chain`，在创建状态机后执行风控预检。
    /// 若配置了 `pg`，在暂存前持久化到 PostgreSQL 并注册幂等键。
    /// 风控拒绝时状态机处于 Pending（可保留用于审计日志）。
    #[tracing::instrument(skip(self, params), fields(symbol = %params.symbol, side = ?params.side, order_type = ?params.order_type))]
    pub async fn execute_order(&mut self, params: &CreateOrderParams) -> Result<OrderStatus, crate::Error> {
        let client_order_id = if params.client_order_id.is_empty() {
            Uuid::new_v4().to_string()
        } else {
            params.client_order_id.clone()
        };

        // 幂等检查（仅当有 PG 时）
        if let Some(ref pool) = self.pg {
            let cid = uuid::Uuid::parse_str(&client_order_id)
                .map_err(|e| crate::Error::Persistence(format!("invalid client_order_id: {e}")))?;
            let idem = IdempotencyStore::new(pool.clone());
            if idem.check(cid).await? {
                // 幂等键已存在 → 返回已有订单状态
                let store = PgOrderStore::new(pool.clone());
                if let Some(status) = store.load_order(cid).await? {
                    return Ok(status);
                }
            }
        }

        let sm = OrderStateMachine::new(OrderStatus::Pending);

        // 风控预检
        if let Some(ref chain) = self.risk_chain {
            chain.pre_check(&sm).await?;
        }

        // 持久化
        if let Some(ref pool) = self.pg {
            self.persist_order(pool, &client_order_id, params, sm.current()).await?;
        }

        // 暂存订单
        let status = sm.current().clone();
        self.orders.insert(client_order_id, sm);

        Ok(status)
    }

    /// 创建新订单，返回 client_order_id（UUID v4）。
    ///
    /// ponytail: 此方法跳过风控 + 持久化，供向后兼容使用。新代码优先使用 `execute_order()`。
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

    async fn sync_status(&self, client_order_id: &str) -> Result<(), crate::Error> {
        if let Some(ref pool) = self.pg {
            let Some(sm) = self.orders.get(client_order_id) else {
                return Ok(());
            };
            let cid = uuid::Uuid::parse_str(client_order_id)
                .map_err(|e| crate::Error::Persistence(format!("invalid client_order_id: {e}")))?;
            let store = PgOrderStore::new(pool.clone());
            let status = sm.current();
            store.update_status(cid, status, None, None, None, None).await?;
        }
        Ok(())
    }

    /// 持久化单个订单到 PG。
    async fn persist_order(
        &self,
        pool: &sqlx::PgPool,
        client_order_id: &str,
        params: &CreateOrderParams,
        status: &OrderStatus,
    ) -> Result<(), crate::Error> {
        let cid = uuid::Uuid::parse_str(client_order_id)
            .map_err(|e| crate::Error::Persistence(format!("invalid client_order_id: {e}")))?;
        let store = PgOrderStore::new(pool.clone());
        store.save_order(
            cid,
            &params.symbol,
            &format!("{:?}", params.side),
            &format!("{:?}", params.order_type),
            params.quantity,
            params.price,
            status,
        ).await?;
        Ok(())
    }

    /// 从 PG 加载非终态订单，恢复 OrderManager 状态。
    ///
    /// 返回恢复的订单数量。仅当 `self.pg` 配置时有效。
    pub async fn recover(&mut self) -> Result<usize, crate::Error> {
        let Some(ref pool) = self.pg else {
            return Ok(0);
        };
        let store = PgOrderStore::new(pool.clone());
        let orders = store.load_non_terminal_orders().await?;
        let count = orders.len();
        for (client_order_id, _symbol, status) in orders {
            let sm = OrderStateMachine::new(status);
            self.orders.insert(client_order_id.to_string(), sm);
        }
        Ok(count)
    }

    /// 更新成交。
    pub async fn update_fill(
        &mut self,
        client_order_id: &str,
        filled_qty: rust_decimal::Decimal,
        avg_price: rust_decimal::Decimal,
    ) -> Result<OrderStatus, crate::Error> {
        let result = self.apply_event(client_order_id, OrderEvent::Fill { filled_qty, avg_price });
        if result.is_ok() {
            self.sync_status(client_order_id).await?;
        }
        result
    }

    /// 更新部分成交。
    pub async fn update_partial_fill(
        &mut self,
        client_order_id: &str,
        filled_qty: rust_decimal::Decimal,
        remaining_qty: rust_decimal::Decimal,
    ) -> Result<OrderStatus, crate::Error> {
        let result = self.apply_event(
            client_order_id,
            OrderEvent::PartialFill {
                filled_qty,
                remaining_qty,
            },
        );
        if result.is_ok() {
            self.sync_status(client_order_id).await?;
        }
        result
    }

    /// 撤单。
    pub async fn cancel_order(&mut self, client_order_id: &str) -> Result<OrderStatus, crate::Error> {
        let result = self.apply_event(client_order_id, OrderEvent::Cancel);
        if result.is_ok() {
            self.sync_status(client_order_id).await?;
        }
        result
    }

    /// 拒绝订单。
    pub async fn reject_order(
        &mut self,
        client_order_id: &str,
        reason: String,
        exchange_code: Option<String>,
    ) -> Result<OrderStatus, crate::Error> {
        let result = self.apply_event(
            client_order_id,
            OrderEvent::Reject {
                reason,
                exchange_code,
            },
        );
        if result.is_ok() {
            self.sync_status(client_order_id).await?;
        }
        result
    }

    /// 标记订单过期。
    pub async fn expire_order(&mut self, client_order_id: &str) -> Result<OrderStatus, crate::Error> {
        let result = self.apply_event(client_order_id, OrderEvent::Expire);
        if result.is_ok() {
            self.sync_status(client_order_id).await?;
        }
        result
    }
}

impl Default for OrderManager {
    fn default() -> Self {
        Self::new()
    }
}

// ---------------------------------------------------------------------------
// 单元测试
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::OrderStatusKind;
    use rust_decimal_macros::dec;

    fn make_params() -> CreateOrderParams {
        CreateOrderParams {
            symbol: "BTC-USDT".into(),
            side: crate::state::OrderSide::Buy,
            order_type: crate::state::OrderType::Market,
            quantity: dec!(1),
            price: None,
            client_order_id: String::new(),
            options: HashMap::new(),
        }
    }

    // ── apply_event（私有方法） ──

    #[test]
    fn apply_event_valid_transition() {
        let mut mgr = OrderManager::new();
        let cid = mgr.submit_order(&make_params());

        let result = mgr.apply_event(&cid, OrderEvent::Submit {
            exchange_order_id: "ex-1".into(),
        });
        assert!(result.is_ok());
        assert_eq!(result.unwrap().kind(), OrderStatusKind::Submitted);
    }

    #[test]
    fn apply_event_invalid_transition() {
        let mut mgr = OrderManager::new();
        let cid = mgr.submit_order(&make_params());

        // Pending → Expire is illegal
        let result = mgr.apply_event(&cid, OrderEvent::Expire);
        assert!(result.is_err());
    }

    #[test]
    fn apply_event_order_not_found() {
        let mut mgr = OrderManager::new();
        let result = mgr.apply_event("nonexistent", OrderEvent::Cancel);
        assert!(result.is_err());
        assert!(result.unwrap_err().to_string().contains("order not found"));
    }

    // ── with_pg / pool 构造器 ──

    #[test]
    fn pool_returns_none_without_pg() {
        let mgr = OrderManager::new();
        assert!(mgr.pool().is_none());
    }

    #[test]
    fn with_risk_chain_pool_is_none() {
        let chain = Arc::new(RiskChain::new(vec![]));
        let mgr = OrderManager::with_risk_chain(chain);
        assert!(mgr.pool().is_none());
    }

    // ── recover 无 PG 返回 0 ──

    #[tokio::test]
    async fn recover_without_pg_returns_zero() {
        let mut mgr = OrderManager::new();
        let count = mgr.recover().await.unwrap();
        assert_eq!(count, 0);
    }
}
