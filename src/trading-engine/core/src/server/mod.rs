use rust_decimal::Decimal;
use tokio::sync::Mutex;
use tracing::info;

use crate::broker::registry::BrokerRegistry;
use crate::engine::OrderManager;
use crate::state::{
    CreateOrderParams, OrderSide, OrderType, OrderStatus, OrderStatusKind, Position, AccountInfo,
};
use crate::pb::trading_engine_server::TradingEngine;
use crate::broker::okx::OkxBroker;
use crate::pb::{
    ExecuteOrderRequest, CancelOrderRequest, GetOrderRequest,
    GetPositionsRequest, GetAccountRequest,
    GetFillsRequest, FillsReply, FillInfo as ProtoFillInfo,
    GetOrdersHistoryRequest, OrdersHistoryReply, OrderHistoryInfo as ProtoOrderHistoryInfo,
    OrderReply, CancelReply, PositionsReply, PositionInfo, AccountReply,
    OrderStatus as ProtoOrderStatus,
};

/// TradingEngine gRPC 服务实现。
///
/// 将 proto 定义的 5 个 RPC 方法分发到 OrderManager 和 BrokerRegistry。
/// 内部字段使用 Mutex 以兼容 tonic 的 &self trait 签名。
pub struct TradingEngineService {
    order_manager: Mutex<OrderManager>,
    broker_registry: std::sync::Mutex<BrokerRegistry>,
    pg_pool: Option<sqlx::PgPool>,
}

impl TradingEngineService {
    /// 创建 TradingEngineService 实例。
    ///
    /// * `order_manager` — 订单状态机管理器（通过 Mutex 支持并发访问）
    /// * `broker_registry` — Broker 注册表（通过 Mutex 支持并发访问）
    /// * `pg_pool` — 可选的 PostgreSQL 连接池
    pub fn new(
        order_manager: OrderManager,
        broker_registry: BrokerRegistry,
        pg_pool: Option<sqlx::PgPool>,
    ) -> Self {
        Self {
            order_manager: Mutex::new(order_manager),
            broker_registry: std::sync::Mutex::new(broker_registry),
            pg_pool,
        }
    }

    /// 返回 PgPool 引用（如未配置则返回 None）。
    pub fn pool(&self) -> Option<&sqlx::PgPool> {
        self.pg_pool.as_ref()
    }
}

// ── 辅助函数 ──

fn proto_side_to_domain(side: i32) -> Result<OrderSide, tonic::Status> {
    match crate::pb::OrderSide::try_from(side) {
        Ok(crate::pb::OrderSide::Buy) => Ok(OrderSide::Buy),
        Ok(crate::pb::OrderSide::Sell) => Ok(OrderSide::Sell),
        _ => Err(tonic::Status::invalid_argument("unknown order side")),
    }
}

fn proto_type_to_domain(typ: i32) -> Result<OrderType, tonic::Status> {
    match crate::pb::OrderType::try_from(typ) {
        Ok(crate::pb::OrderType::Market) => Ok(OrderType::Market),
        Ok(crate::pb::OrderType::Limit) => Ok(OrderType::Limit),
        Ok(crate::pb::OrderType::StopMarket) => Ok(OrderType::StopMarket),
        Ok(crate::pb::OrderType::StopLimit) => Ok(OrderType::StopLimit),
        _ => Err(tonic::Status::invalid_argument("unknown order type")),
    }
}

fn parse_decimal(s: &str) -> Result<Decimal, tonic::Status> {
    Decimal::from_str_exact(s)
        .map_err(|e| tonic::Status::invalid_argument(format!("invalid decimal: {e}")))
}

fn domain_status_to_proto(status: &OrderStatus) -> i32 {
    (match status.kind() {
        OrderStatusKind::Pending => ProtoOrderStatus::Pending,
        OrderStatusKind::Submitted => ProtoOrderStatus::Submitted,
        OrderStatusKind::PartialFill => ProtoOrderStatus::PartialFill,
        OrderStatusKind::Filled => ProtoOrderStatus::Filled,
        OrderStatusKind::Rejected => ProtoOrderStatus::Rejected,
        OrderStatusKind::Cancelled => ProtoOrderStatus::Cancelled,
        OrderStatusKind::Expired => ProtoOrderStatus::Expired,
    }) as i32
}

fn status_to_order_reply(client_order_id: &str, status: &OrderStatus, now_ms: i64) -> OrderReply {
    let (filled_qty, avg_price) = match status {
        OrderStatus::Filled { filled_qty, avg_price } => {
            (filled_qty.to_string(), avg_price.to_string())
        }
        OrderStatus::PartialFill { filled_qty, .. } => {
            (filled_qty.to_string(), "0".into())
        }
        _ => ("0".into(), "0".into()),
    };
    let exchange_order_id = match status {
        OrderStatus::Submitted { exchange_order_id } => exchange_order_id.clone(),
        _ => String::new(),
    };
    OrderReply {
        order_id: String::new(), // ponytail: 使用 client_order_id 作为主键，order_id 暂不生成
        client_order_id: client_order_id.to_string(),
        exchange_order_id,
        status: domain_status_to_proto(status),
        filled_qty,
        avg_price,
        created_at: now_ms,
    }
}

/// 将 domain Position 转为 proto PositionInfo。
fn position_to_proto(pos: &Position) -> PositionInfo {
    PositionInfo {
        symbol: pos.symbol.clone(),
        quantity: pos.quantity.to_string(),
        avg_entry_price: pos.avg_entry_price.to_string(),
        current_price: pos.current_price.to_string(),
        unrealized_pnl: pos.unrealized_pnl.to_string(),
        margin: pos.margin.to_string(),
    }
}

/// 将 domain AccountInfo 转为 proto AccountReply。
fn account_to_proto(acc: &AccountInfo) -> AccountReply {
    AccountReply {
        total_equity: acc.total_equity.to_string(),
        cash_balance: acc.cash_balance.to_string(),
        frozen: acc.frozen.to_string(),
        margin_used: acc.margin_used.to_string(),
        margin_available: acc.margin_available.to_string(),
    }
}

// ── tonic TradingEngine trait 实现 ──

#[tonic::async_trait]
impl TradingEngine for TradingEngineService {
    async fn execute_order(
        &self,
        request: tonic::Request<ExecuteOrderRequest>,
    ) -> Result<tonic::Response<OrderReply>, tonic::Status> {
        let req = request.into_inner();
        info!(symbol = %req.symbol, "execute_order");

        let side = proto_side_to_domain(req.side)?;
        let order_type = proto_type_to_domain(req.order_type)?;
        let quantity = parse_decimal(&req.quantity)?;
        let price = req.price.as_ref()
            .map(|p| parse_decimal(p))
            .transpose()?;
        let client_order_id = if req.client_order_id.is_empty() {
            uuid::Uuid::new_v4().to_string()
        } else {
            req.client_order_id.clone()
        };

        let params = CreateOrderParams {
            symbol: req.symbol,
            side,
            order_type,
            quantity,
            price,
            client_order_id: client_order_id.clone(),
            options: std::collections::HashMap::new(),
        };

        // ponytail: execute_order 使用 `&mut self` 但 tonic trait 只给 `&self`，
        // 所以用 Mutex 保护。未来可考虑将 OrderManager 改为内部可变性（如 RefCell / RwLock）。
        let mut mgr = self.order_manager.lock().await;
        let status = mgr.execute_order(&params).await
            .map_err(|e| tonic::Status::internal(e.to_string()))?;

        let reply = status_to_order_reply(&client_order_id, &status, chrono::Utc::now().timestamp_millis());
        Ok(tonic::Response::new(reply))
    }

    async fn cancel_order(
        &self,
        request: tonic::Request<CancelOrderRequest>,
    ) -> Result<tonic::Response<CancelReply>, tonic::Status> {
        let req = request.into_inner();
        info!(order_id = %req.order_id, "cancel_order");

        let mut mgr = self.order_manager.lock().await;
        // ponytail: 当前 cancel_order 用 client_order_id 识别，proto 传的是 order_id。
        // 在 order_id ↔ client_order_id 映射未实现前，直接透传 order_id 作为 client_order_id。
        let result = mgr.cancel_order(&req.order_id).await
            .map_err(|e| tonic::Status::internal(e.to_string()))?;

        let exchange_order_id = match result {
            OrderStatus::Cancelled => String::new(),
            _ => String::new(),
        };
        Ok(tonic::Response::new(CancelReply {
            success: true,
            exchange_order_id,
        }))
    }

    async fn get_order(
        &self,
        request: tonic::Request<GetOrderRequest>,
    ) -> Result<tonic::Response<OrderReply>, tonic::Status> {
        let req = request.into_inner();
        info!(order_id = %req.order_id, "get_order");

        let mgr = self.order_manager.lock().await;
        let status = mgr.get_order(&req.order_id)
            .ok_or_else(|| tonic::Status::not_found(format!("order {} not found", req.order_id)))?;

        let reply = status_to_order_reply(&req.order_id, status, chrono::Utc::now().timestamp_millis());
        Ok(tonic::Response::new(reply))
    }

    async fn get_positions(
        &self,
        request: tonic::Request<GetPositionsRequest>,
    ) -> Result<tonic::Response<PositionsReply>, tonic::Status> {
        let req = request.into_inner();
        info!(exchange = %req.exchange, "get_positions");

        let broker = {
            let mut reg = self.broker_registry.lock()
                .map_err(|e| tonic::Status::internal(format!("broker registry lock: {e}")))?;
            reg.get(&req.exchange)
                .map_err(|e| tonic::Status::not_found(e.to_string()))?
        };

        let symbols: Vec<&str> = req.symbols.iter().map(|s| s.as_str()).collect();
        let positions = broker.get_positions(&symbols).await
            .map_err(|e| tonic::Status::internal(e.to_string()))?;

        let proto_positions: Vec<PositionInfo> = positions.iter()
            .map(position_to_proto)
            .collect();

        Ok(tonic::Response::new(PositionsReply {
            positions: proto_positions,
        }))
    }

    async fn get_account(
        &self,
        request: tonic::Request<GetAccountRequest>,
    ) -> Result<tonic::Response<AccountReply>, tonic::Status> {
        let req = request.into_inner();
        info!(exchange = %req.exchange, "get_account");

        let broker = {
            let mut reg = self.broker_registry.lock()
                .map_err(|e| tonic::Status::internal(format!("broker registry lock: {e}")))?;
            reg.get(&req.exchange)
                .map_err(|e| tonic::Status::not_found(e.to_string()))?
        };

        let account = broker.get_account().await
            .map_err(|e| tonic::Status::internal(e.to_string()))?;

        Ok(tonic::Response::new(account_to_proto(&account)))
    }

    async fn get_fills(
        &self,
        request: tonic::Request<GetFillsRequest>,
    ) -> Result<tonic::Response<FillsReply>, tonic::Status> {
        let req = request.into_inner();
        info!(exchange = %req.exchange, "get_fills");

        let exchange = req.exchange.to_lowercase();
        let broker = {
            let mut reg = self.broker_registry.lock()
                .map_err(|e| tonic::Status::internal(format!("broker registry lock: {e}")))?;
            reg.get(&exchange)
                .map_err(|e| tonic::Status::not_found(e.to_string()))?
        };

        let okx = broker.as_any().downcast_ref::<OkxBroker>()
            .ok_or_else(|| tonic::Status::invalid_argument(
                "fills not supported for this exchange"
            ))?;

        let fills = okx.get_fills(
            if req.inst_type.is_empty() { "SWAP" } else { &req.inst_type },
            req.begin,
            req.end,
            if req.limit == 0 { 100 } else { req.limit },
        ).await.map_err(|e| tonic::Status::internal(e.to_string()))?;

        let proto_fills: Vec<ProtoFillInfo> = fills.iter().map(|f| ProtoFillInfo {
            inst_id: f.inst_id.clone(),
            trade_id: f.trade_id.clone(),
            order_id: f.order_id.clone(),
            side: f.side.clone(),
            fill_px: f.fill_px.to_string(),
            fill_qty: f.fill_qty.to_string(),
            fill_time: f.fill_time,
            fee: f.fee.to_string(),
            fee_ccy: f.fee_ccy.clone(),
            pnl: f.pnl.to_string(),
            pos_side: f.pos_side.clone(),
        }).collect();

        Ok(tonic::Response::new(FillsReply { fills: proto_fills }))
    }

    async fn get_orders_history(
        &self,
        request: tonic::Request<GetOrdersHistoryRequest>,
    ) -> Result<tonic::Response<OrdersHistoryReply>, tonic::Status> {
        let req = request.into_inner();
        info!(exchange = %req.exchange, "get_orders_history");

        let exchange = req.exchange.to_lowercase();
        let broker = {
            let mut reg = self.broker_registry.lock()
                .map_err(|e| tonic::Status::internal(format!("broker registry lock: {e}")))?;
            reg.get(&exchange)
                .map_err(|e| tonic::Status::not_found(e.to_string()))?
        };

        let okx = broker.as_any().downcast_ref::<OkxBroker>()
            .ok_or_else(|| tonic::Status::invalid_argument(
                "orders history not supported for this exchange"
            ))?;

        let orders = okx.get_orders_history(
            if req.inst_type.is_empty() { "SWAP" } else { &req.inst_type },
            &req.state,
            req.begin,
            req.end,
            if req.limit == 0 { 100 } else { req.limit },
        ).await.map_err(|e| tonic::Status::internal(e.to_string()))?;

        let proto_orders: Vec<ProtoOrderHistoryInfo> = orders.iter().map(|o| ProtoOrderHistoryInfo {
            inst_id: o.inst_id.clone(),
            order_id: o.order_id.clone(),
            side: o.side.clone(),
            pos_side: o.pos_side.clone(),
            order_type: o.order_type.clone(),
            sz: o.sz.to_string(),
            fill_sz: o.fill_sz.to_string(),
            avg_px: o.avg_px.to_string(),
            state: o.state.clone(),
            c_time: o.c_time,
            u_time: o.u_time,
            pnl: o.pnl.to_string(),
            fill_fee: o.fill_fee.to_string(),
            fill_fee_ccy: o.fill_fee_ccy.clone(),
            px: o.px.to_string(),
            category: o.category.clone(),
            lever: o.lever.clone(),
            exchange: o.exchange.clone(),
        }).collect();

        Ok(tonic::Response::new(OrdersHistoryReply { orders: proto_orders }))
    }
}

// ---------------------------------------------------------------------------
// 单元测试 — 辅助函数
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use rust_decimal_macros::dec;
    use crate::state::{OrderSide, OrderType};

    // ── proto_side_to_domain ──

    #[test]
    fn side_buy() {
        let result = proto_side_to_domain(crate::pb::OrderSide::Buy as i32);
        assert_eq!(result.unwrap(), OrderSide::Buy);
    }

    #[test]
    fn side_sell() {
        let result = proto_side_to_domain(crate::pb::OrderSide::Sell as i32);
        assert_eq!(result.unwrap(), OrderSide::Sell);
    }

    #[test]
    fn side_unspecified_is_error() {
        let result = proto_side_to_domain(crate::pb::OrderSide::Unspecified as i32);
        assert!(result.is_err());
    }

    // ── proto_type_to_domain ──

    #[test]
    fn order_type_market() {
        let result = proto_type_to_domain(crate::pb::OrderType::Market as i32);
        assert_eq!(result.unwrap(), OrderType::Market);
    }

    #[test]
    fn order_type_limit() {
        let result = proto_type_to_domain(crate::pb::OrderType::Limit as i32);
        assert_eq!(result.unwrap(), OrderType::Limit);
    }

    #[test]
    fn order_type_unspecified_is_error() {
        let result = proto_type_to_domain(crate::pb::OrderType::Unspecified as i32);
        assert!(result.is_err());
    }

    // ── parse_decimal ──

    #[test]
    fn parse_decimal_valid() {
        let result = parse_decimal("123.45");
        assert_eq!(result.unwrap(), dec!(123.45));
    }

    #[test]
    fn parse_decimal_invalid() {
        let result = parse_decimal("not-a-number");
        assert!(result.is_err());
    }

    #[test]
    fn parse_decimal_zero() {
        let result = parse_decimal("0");
        assert_eq!(result.unwrap(), dec!(0));
    }

    // ── domain_status_to_proto ──

    #[test]
    fn status_pending_to_proto() {
        let result = domain_status_to_proto(&OrderStatus::Pending);
        assert_eq!(result, crate::pb::OrderStatus::Pending as i32);
    }

    #[test]
    fn status_filled_to_proto() {
        let result = domain_status_to_proto(&OrderStatus::Filled { filled_qty: dec!(1), avg_price: dec!(100) });
        assert_eq!(result, crate::pb::OrderStatus::Filled as i32);
    }

    #[test]
    fn status_rejected_to_proto() {
        let result = domain_status_to_proto(&OrderStatus::Rejected { reason: "bad".into(), exchange_code: None });
        assert_eq!(result, crate::pb::OrderStatus::Rejected as i32);
    }

    #[test]
    fn status_cancelled_to_proto() {
        let result = domain_status_to_proto(&OrderStatus::Cancelled);
        assert_eq!(result, crate::pb::OrderStatus::Cancelled as i32);
    }

    // ── status_to_order_reply ──

    #[test]
    fn order_reply_for_pending() {
        let reply = status_to_order_reply("test-cid", &OrderStatus::Pending, 1000);
        assert_eq!(reply.client_order_id, "test-cid");
        assert_eq!(reply.status, crate::pb::OrderStatus::Pending as i32);
        assert_eq!(reply.filled_qty, "0");
    }

    #[test]
    fn order_reply_for_filled() {
        let reply = status_to_order_reply("cid", &OrderStatus::Filled { filled_qty: dec!(5), avg_price: dec!(100) }, 2000);
        assert_eq!(reply.status, crate::pb::OrderStatus::Filled as i32);
        assert_eq!(reply.filled_qty, "5");
        assert_eq!(reply.avg_price, "100");
    }

    // ── position_to_proto / account_to_proto ──

    #[test]
    fn position_conversion() {
        let pos = Position {
            symbol: "BTC-USDT".into(),
            quantity: dec!(1),
            avg_entry_price: dec!(50000),
            current_price: dec!(51000),
            unrealized_pnl: dec!(1000),
            margin: dec!(25000),
        };
        let proto = position_to_proto(&pos);
        assert_eq!(proto.symbol, "BTC-USDT");
        assert_eq!(proto.quantity, "1");
        assert_eq!(proto.unrealized_pnl, "1000");
    }

    #[test]
    fn account_conversion() {
        let acc = AccountInfo {
            total_equity: dec!(100000),
            cash_balance: dec!(50000),
            frozen: dec!(10000),
            margin_used: dec!(25000),
            margin_available: dec!(15000),
        };
        let proto = account_to_proto(&acc);
        assert_eq!(proto.total_equity, "100000");
        assert_eq!(proto.cash_balance, "50000");
    }
}
