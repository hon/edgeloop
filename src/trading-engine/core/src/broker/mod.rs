pub mod okx;
pub mod paper;
pub mod registry;

use crate::state::order::OrderStatus;
use crate::state::AccountInfo;
use crate::state::OrderType;
use crate::state::Position;
use crate::market_type::MarketType;
use async_trait::async_trait;
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

// ---------------------------------------------------------------------------
// BrokerCapabilities
// ---------------------------------------------------------------------------

/// Broker Adapter 的能力声明。
///
/// `services/live-trading` 在下单前通过 `capabilities()` 校验参数合法性，
/// 拒绝不兼容的请求。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BrokerCapabilities {
    pub exchange: &'static str,
    pub market_type: MarketType,
    pub supported_order_types: Vec<OrderType>,
    pub supports_cancel: bool,
    pub supports_batch_query: bool,
    pub supports_websocket_update: bool,
    pub max_leverage: u32,
    pub min_order_quantity: Decimal,
    pub requires_price_precision: u32,
    pub requires_quantity_precision: u32,
}

// ---------------------------------------------------------------------------
// BrokerGateway trait
// ---------------------------------------------------------------------------

/// Broker Gateway 核心接口。
///
/// 每个 Adapter 通过 `exchange()` 返回的标识符即为 `BrokerRegistry` 的注册键。
#[async_trait]
pub trait BrokerGateway: Send + Sync {
    /// 交易所标识（如 "OKX"、"IBKR"、"CTP"），同时也是 `BrokerRegistry` 的注册键
    fn exchange(&self) -> &str;

    /// 市场类型
    fn market_type(&self) -> MarketType;

    /// 能力声明
    fn capabilities(&self) -> BrokerCapabilities;

    /// 连接/认证
    async fn connect(&self, config: &ConnectConfig) -> Result<(), super::Error>;

    /// 下单
    async fn create_order(
        &self,
        params: &CreateOrderParams,
    ) -> Result<OrderStatus, super::Error>;

    /// 撤单
    async fn cancel_order(&self, order_id: &str) -> Result<(), super::Error>;

    /// 查询订单状态
    async fn get_order(
        &self,
        order_id: &str,
    ) -> Result<OrderStatus, super::Error>;

    /// 批量查询订单状态（崩溃恢复用）
    async fn get_orders(
        &self,
        order_ids: &[&str],
    ) -> Result<Vec<OrderStatus>, super::Error>;

    /// 查询持仓
    async fn get_positions(
        &self,
        symbols: &[&str],
    ) -> Result<Vec<Position>, super::Error>;

    /// 查询账户信息
    async fn get_account(&self) -> Result<AccountInfo, super::Error>;

    /// 返回 &dyn Any 引用，用于 gRPC handler 中 downcast 到具体 Broker 类型。
    fn as_any(&self) -> &dyn std::any::Any;
}

// ---------------------------------------------------------------------------
// ConnectConfig
// ---------------------------------------------------------------------------

/// 连接配置。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectConfig {
    pub api_key: Option<String>,
    pub secret_key: Option<String>,
    pub base_url: Option<String>,
    pub extra: std::collections::HashMap<String, serde_json::Value>,
}

// Re-export for convenience
pub use crate::state::order::CreateOrderParams;
