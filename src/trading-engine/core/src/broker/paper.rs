use std::collections::HashMap;
use std::sync::Mutex;

use async_trait::async_trait;
use chrono::{NaiveDate, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

use super::{BrokerCapabilities, BrokerGateway, ConnectConfig};
use crate::market_type::MarketType;
use crate::state::order::CreateOrderParams;
use crate::state::{AccountInfo, OrderSide, OrderStatus, OrderType, Position};
use crate::Error;

// ---------------------------------------------------------------------------
// PaperBrokerConfig
// ---------------------------------------------------------------------------

/// PaperBroker 配置。
///
/// `market_type` 可选值：`"crypto"`、`"a-stock"`、`"forex"`、`"futures"`（不区分大小写）。
/// `initial_equity` 默认 1,000,000。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaperBrokerConfig {
    pub market_type: String,
    #[serde(default = "default_equity")]
    pub initial_equity: Decimal,
}

fn default_equity() -> Decimal {
    Decimal::new(1_000_000, 0)
}

// ---------------------------------------------------------------------------
// 内部账户状态
// ---------------------------------------------------------------------------

/// PaperBroker 模拟持仓记录（含买入日期用于 A 股 T+1 检查）。
#[derive(Debug, Clone)]
struct PaperPosition {
    symbol: String,
    quantity: Decimal,
    avg_price: Decimal,
    buy_date: NaiveDate,
}

/// PaperBroker 模拟账户。
#[derive(Debug, Clone)]
struct PaperAccount {
    equity: Decimal,
    cash: Decimal,
    positions: HashMap<String, PaperPosition>,
    #[allow(dead_code)]
    created_at: i64,
}

// ---------------------------------------------------------------------------
// PaperBroker
// ---------------------------------------------------------------------------

/// PaperBroker — 内存撮合模拟交易所。
///
/// 支持 Crypto（市价单即时成交）、A-Stock（T+1 卖出限制）、Forex 三种市场类型。
/// 所有 BrokerGateway 方法均为 `&self`，内部通过 `Mutex` 同步。
pub struct PaperBroker {
    exchange: String,
    market_type: MarketType,
    #[allow(dead_code)]
    config: PaperBrokerConfig,
    account: Mutex<PaperAccount>,
    orders: Mutex<HashMap<String, OrderStatus>>,
    next_order_id: Mutex<u64>,
}

impl PaperBroker {
    pub fn new(config: PaperBrokerConfig) -> Self {
        let market_type = match config.market_type.to_lowercase().as_str() {
            "crypto" => MarketType::Crypto,
            "a-stock" | "astock" => MarketType::AStock,
            "forex" => MarketType::Forex,
            "futures" => MarketType::Futures,
            _ => MarketType::Crypto,
        };
        let equity = config.initial_equity;
        Self {
            exchange: "PaperBroker".to_string(),
            market_type,
            config,
            account: Mutex::new(PaperAccount {
                equity,
                cash: equity,
                positions: HashMap::new(),
                created_at: Utc::now().timestamp_millis(),
            }),
            orders: Mutex::new(HashMap::new()),
            next_order_id: Mutex::new(1),
        }
    }

    fn next_exchange_id(counter: &mut u64) -> String {
        let id = *counter;
        *counter += 1;
        format!("PB{:010}", id)
    }
}

#[async_trait]
impl BrokerGateway for PaperBroker {
    fn exchange(&self) -> &str {
        &self.exchange
    }

    fn market_type(&self) -> MarketType {
        self.market_type
    }

    fn capabilities(&self) -> BrokerCapabilities {
        BrokerCapabilities {
            exchange: "PaperBroker",
            market_type: self.market_type,
            supported_order_types: vec![OrderType::Market],
            supports_cancel: true,
            supports_batch_query: true,
            supports_websocket_update: false,
            max_leverage: 1,
            min_order_quantity: Decimal::new(1, 2),
            requires_price_precision: 2,
            requires_quantity_precision: 4,
        }
    }

    async fn connect(&self, _config: &ConnectConfig) -> Result<(), Error> {
        Ok(())
    }

    async fn create_order(
        &self,
        params: &CreateOrderParams,
    ) -> Result<OrderStatus, Error> {
        if params.quantity <= Decimal::ZERO {
            return Err(Error::Broker("invalid quantity".to_string()));
        }

        let mut account = self
            .account
            .lock()
            .map_err(|e| Error::Broker(e.to_string()))?;

        // A 股 T+1 检查
        if self.market_type == MarketType::AStock && params.side == OrderSide::Sell {
            if let Some(pos) = account.positions.get(&params.symbol) {
                let today = Utc::now().date_naive();
                if pos.buy_date == today {
                    return Err(Error::Broker(
                        "T+1 restriction: cannot sell same-day purchase".to_string(),
                    ));
                }
            }
        }

        let mut orders = self
            .orders
            .lock()
            .map_err(|e| Error::Broker(e.to_string()))?;
        let mut counter = self
            .next_order_id
            .lock()
            .map_err(|e| Error::Broker(e.to_string()))?;

        let exchange_order_id = Self::next_exchange_id(&mut counter);
        let price = params.price.unwrap_or(Decimal::new(50000, 0));

        let pos = account
            .positions
            .entry(params.symbol.clone())
            .or_insert(PaperPosition {
                symbol: params.symbol.clone(),
                quantity: Decimal::ZERO,
                avg_price: Decimal::ZERO,
                buy_date: Utc::now().date_naive(),
            });

        match params.side {
            OrderSide::Buy => {
                pos.quantity += params.quantity;
                pos.avg_price = price;
                pos.buy_date = Utc::now().date_naive();
            }
            OrderSide::Sell => {
                pos.quantity -= params.quantity;
            }
        }

        let status = OrderStatus::Filled {
            filled_qty: params.quantity,
            avg_price: price,
        };

        orders.insert(exchange_order_id, status.clone());
        Ok(status)
    }

    async fn cancel_order(&self, order_id: &str) -> Result<(), Error> {
        let mut orders = self
            .orders
            .lock()
            .map_err(|e| Error::Broker(e.to_string()))?;
        if orders.remove(order_id).is_some() {
            Ok(())
        } else {
            Err(Error::Broker(format!("order not found: {}", order_id)))
        }
    }

    async fn get_order(&self, order_id: &str) -> Result<OrderStatus, Error> {
        let orders = self
            .orders
            .lock()
            .map_err(|e| Error::Broker(e.to_string()))?;
        orders
            .get(order_id)
            .cloned()
            .ok_or_else(|| Error::Broker(format!("order not found: {}", order_id)))
    }

    async fn get_orders(
        &self,
        order_ids: &[&str],
    ) -> Result<Vec<OrderStatus>, Error> {
        let orders = self
            .orders
            .lock()
            .map_err(|e| Error::Broker(e.to_string()))?;
        Ok(order_ids
            .iter()
            .filter_map(|id| orders.get(*id).cloned())
            .collect())
    }

    async fn get_positions(
        &self,
        _symbols: &[&str],
    ) -> Result<Vec<Position>, Error> {
        let account = self
            .account
            .lock()
            .map_err(|e| Error::Broker(e.to_string()))?;
        let positions: Vec<Position> = account
            .positions
            .iter()
            .filter(|(_, p)| p.quantity > Decimal::ZERO)
            .map(|(_, p)| Position {
                symbol: p.symbol.clone(),
                quantity: p.quantity,
                avg_entry_price: p.avg_price,
                current_price: p.avg_price,
                unrealized_pnl: Decimal::ZERO,
                margin: Decimal::ZERO,
            })
            .collect();
        Ok(positions)
    }

    fn as_any(&self) -> &dyn std::any::Any {
        self
    }

    async fn get_account(&self) -> Result<AccountInfo, Error> {
        let account = self
            .account
            .lock()
            .map_err(|e| Error::Broker(e.to_string()))?;
        Ok(AccountInfo {
            total_equity: account.equity,
            cash_balance: account.cash,
            frozen: Decimal::ZERO,
            margin_used: Decimal::ZERO,
            margin_available: account.cash,
        })
    }
}

// ---------------------------------------------------------------------------
// 工厂函数
// ---------------------------------------------------------------------------

/// PaperBroker 工厂函数，兼容 `BrokerRegistry::register()` 签名。
///
/// # 参数
///
/// * `config` — JSON 对象，支持字段：`market_type`（字符串，默认 `"crypto"`）、`initial_equity`（字符串格式 Decimal，默认 `"1000000"`）。
///
/// # 返回
///
/// 已初始化的 `PaperBroker` 实例，装箱为 `Box<dyn BrokerGateway>`。
///
/// # 示例
///
/// ```ignore
/// use trading_engine_core::broker::paper::create_paper_broker;
/// let broker = create_paper_broker(&serde_json::json!({
///     "market_type": "a-stock",
///     "initial_equity": "500000"
/// }));
/// assert_eq!(broker.exchange(), "PaperBroker");
/// ```
pub fn create_paper_broker(config: &serde_json::Value) -> Box<dyn BrokerGateway> {
    let cfg: PaperBrokerConfig = serde_json::from_value(config.clone()).unwrap_or_else(|_| {
        PaperBrokerConfig {
            market_type: "crypto".to_string(),
            initial_equity: default_equity(),
        }
    });
    Box::new(PaperBroker::new(cfg))
}
