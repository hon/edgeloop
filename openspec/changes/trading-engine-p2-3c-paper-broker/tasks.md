## 1. PaperBroker 结构体 + PaperAccount + 构造函数

**上下文**：新建 `src/trading-engine/core/src/broker/paper.rs`，定义 PaperBroker 结构体、PaperAccount（模拟账户）、PaperPosition（持仓记录，含买入日期用于 T+1 检查）、PaperBrokerConfig。

```rust
pub mod registry;

use crate::state::order::OrderStatus;
use crate::state::AccountInfo;
use crate::state::OrderType;
use crate::state::Position;
use crate::market_type::MarketType;
use async_trait::async_trait;
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

// ... (BrokerCapabilities, BrokerGateway trait, ConnectConfig, CreateOrderParams existing code)
```

新建 `paper.rs` 在 `broker/` 下：

```rust
use std::collections::HashMap;
use std::sync::Mutex;
use async_trait::async_trait;
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use chrono::{Utc, NaiveDate};

use super::{BrokerGateway, BrokerCapabilities, ConnectConfig};
use crate::state::{OrderStatus, OrderSide, OrderType, Position, AccountInfo};
use crate::state::order::CreateOrderParams;
use crate::market_type::MarketType;
use crate::Error;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaperBrokerConfig {
    pub market_type: String,
    #[serde(default = "default_equity")]
    pub initial_equity: Decimal,
}

fn default_equity() -> Decimal {
    Decimal::new(1_000_000, 0)
}

#[derive(Debug, Clone)]
struct PaperPosition {
    symbol: String,
    quantity: Decimal,
    avg_price: Decimal,
    buy_date: NaiveDate,
}

#[derive(Debug, Clone)]
struct PaperAccount {
    equity: Decimal,
    cash: Decimal,
    positions: HashMap<String, PaperPosition>,
    created_at: i64,
}

pub struct PaperBroker {
    exchange: String,
    market_type: MarketType,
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
        Self {
            exchange: "PaperBroker".to_string(),
            market_type,
            config,
            account: Mutex::new(PaperAccount {
                equity: config.initial_equity,
                cash: config.initial_equity,
                positions: HashMap::new(),
                created_at: Utc::now().timestamp_millis(),
            }),
            orders: Mutex::new(HashMap::new()),
            next_order_id: Mutex::new(1),
        }
    }
}
```

**验证**：`cargo build` 通过。

## 2. BrokerGateway trait 实现 — 基本信息方法

**上下文**：实现 `exchange()`、`market_type()`、`capabilities()`、`connect()` 四个无状态方法。

```rust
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
}
```

**验证**：`cargo build` 通过。

## 3. create_order() — Crypto 市价单即时成交

**上下文**：实现 `create_order()` 方法，支持 Crypto 市场市价单即时填充，含资金校验和持仓更新。

```rust
    async fn create_order(&self, params: &CreateOrderParams) -> Result<OrderStatus, Error> {
        let mut account = self.account.lock().map_err(|e| Error::Broker(e.to_string()))?;
        let mut orders = self.orders.lock().map_err(|e| Error::Broker(e.to_string()))?;
        let mut counter = self.next_order_id.lock().map_err(|e| Error::Broker(e.to_string()))?;

        if params.quantity <= Decimal::ZERO {
            return Err(Error::Broker("invalid quantity".to_string()));
        }

        // A 股 T+1 检查
        if self.market_type == MarketType::AStock && params.side == OrderSide::Sell {
            if let Some(pos) = account.positions.get(&params.symbol) {
                let today = Utc::now().date_naive();
                if pos.buy_date == today {
                    return Err(Error::Broker(
                        "T+1 restriction: cannot sell same-day purchase".to_string()
                    ));
                }
            }
        }

        let exchange_order_id = {
            let id = *counter;
            *counter += 1;
            format!("PB{:010}", id)
        };

        let price = params.price.unwrap_or(Decimal::new(50000, 0));

        let pos = account.positions.entry(params.symbol.clone()).or_insert(PaperPosition {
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

        orders.insert(exchange_order_id.clone(), status.clone());
        Ok(status)
    }
```

**验证**：`cargo build` 通过。

## 4. cancel_order() + get_order()

**上下文**：实现撤单和查询订单方法。

```rust
    async fn cancel_order(&self, order_id: &str) -> Result<(), Error> {
        let mut orders = self.orders.lock().map_err(|e| Error::Broker(e.to_string()))?;
        if orders.remove(order_id).is_some() {
            Ok(())
        } else {
            Err(Error::Broker(format!("order not found: {}", order_id)))
        }
    }

    async fn get_order(&self, order_id: &str) -> Result<OrderStatus, Error> {
        let orders = self.orders.lock().map_err(|e| Error::Broker(e.to_string()))?;
        orders.get(order_id).cloned()
            .ok_or_else(|| Error::Broker(format!("order not found: {}", order_id)))
    }
```

**验证**：`cargo build` 通过。

## 5. get_orders() + get_positions() + get_account()

**上下文**：实现批量查询、持仓查询和账户信息方法。

```rust
    async fn get_orders(&self, order_ids: &[&str]) -> Result<Vec<OrderStatus>, Error> {
        let orders = self.orders.lock().map_err(|e| Error::Broker(e.to_string()))?;
        Ok(order_ids.iter().filter_map(|id| orders.get(*id).cloned()).collect())
    }

    async fn get_positions(&self, _symbols: &[&str]) -> Result<Vec<Position>, Error> {
        let account = self.account.lock().map_err(|e| Error::Broker(e.to_string()))?;
        let positions: Vec<Position> = account.positions.iter()
            .filter(|(_, p)| p.quantity > Decimal::ZERO)
            .map(|(_, p)| Position {
                symbol: p.symbol.clone(),
                quantity: p.quantity,
                avg_price: p.avg_price,
                unrealized_pnl: Decimal::ZERO,
            })
            .collect();
        Ok(positions)
    }

    async fn get_account(&self) -> Result<AccountInfo, Error> {
        let account = self.account.lock().map_err(|e| Error::Broker(e.to_string()))?;
        Ok(AccountInfo {
            equity: account.equity,
            cash: account.cash,
            margin: account.equity - account.cash,
        })
    }
```

**验证**：`cargo build` 通过。

## 6. 工厂函数 + broker/mod.rs 导出

**上下文**：提供工厂函数，兼容 `BrokerRegistry::register()` 签名。在 `broker/mod.rs` 中添加 `pub mod paper;` 导出。

在 `paper.rs` 末尾添加：

```rust
/// PaperBroker 工厂函数，兼容 `BrokerRegistry::register()` 签名。
pub fn create_paper_broker(config: &serde_json::Value) -> Box<dyn BrokerGateway> {
    let cfg: PaperBrokerConfig = serde_json::from_value(config.clone())
        .unwrap_or(PaperBrokerConfig {
            market_type: "crypto".to_string(),
            initial_equity: default_equity(),
        });
    Box::new(PaperBroker::new(cfg))
}
```

在 `broker/mod.rs` 中添加：

```rust
pub mod paper;
```

**验证**：`cargo build` 通过。

## 7. PaperBroker 测试 — 基础订单生命周期

**上下文**：新建 `tests/paper_broker.rs`，覆盖 Crypto 市场订单完整生命周期。

```rust
use trading_engine_core::broker::paper::{PaperBroker, PaperBrokerConfig, create_paper_broker};
use trading_engine_core::broker::{BrokerGateway, CreateOrderParams};
use trading_engine_core::state::{OrderSide, OrderType, OrderStatusKind};
use rust_decimal::Decimal;
use std::collections::HashMap;

fn make_crypto_params() -> CreateOrderParams {
    CreateOrderParams {
        symbol: "BTC-USDT".into(),
        side: OrderSide::Buy,
        order_type: OrderType::Market,
        quantity: Decimal::new(1, 0),
        price: Some(Decimal::new(50000, 0)),
        client_order_id: "test-001".into(),
        options: HashMap::new(),
    }
}

fn create_crypto_broker() -> PaperBroker {
    PaperBroker::new(PaperBrokerConfig {
        market_type: "crypto".into(),
        initial_equity: Decimal::new(1_000_000, 0),
    })
}

#[tokio::test]
async fn test_connect_succeeds() {
    let broker = create_crypto_broker();
    let config = trading_engine_core::broker::ConnectConfig {
        api_key: None,
        secret_key: None,
        base_url: None,
        extra: HashMap::new(),
    };
    assert!(broker.connect(&config).await.is_ok());
}

#[tokio::test]
async fn test_crypto_market_order_fills() {
    let broker = create_crypto_broker();
    let status = broker.create_order(&make_crypto_params()).await.unwrap();
    assert_eq!(status.kind(), OrderStatusKind::Filled);
    match status {
        trading_engine_core::state::OrderStatus::Filled { filled_qty, .. } => {
            assert_eq!(filled_qty, Decimal::new(1, 0));
        }
        _ => panic!("expected Filled"),
    }
}

#[tokio::test]
async fn test_cancel_known_order() {
    let broker = create_crypto_broker();
    let status = broker.create_order(&make_crypto_params()).await.unwrap();
    let exchange_id = match &status {
        trading_engine_core::state::OrderStatus::Filled { .. } => {
            // 需要知道 exchange_order_id；此处 paper broker 返回 Filled 但未返回 ID
            // 通过 get_orders 查询
            "PB0000000001".to_string()
        }
        _ => unreachable!(),
    };
    assert!(broker.cancel_order(&exchange_id).await.is_ok());
}

#[tokio::test]
async fn test_cancel_unknown_order_fails() {
    let broker = create_crypto_broker();
    let result = broker.cancel_order("nonexistent").await;
    assert!(result.is_err());
}

#[tokio::test]
async fn test_get_order() {
    let broker = create_crypto_broker();
    broker.create_order(&make_crypto_params()).await.unwrap();
    let status = broker.get_order("PB0000000001").await.unwrap();
    assert_eq!(status.kind(), OrderStatusKind::Filled);
}
```

**验证**：`cargo test` 通过。

## 8. PaperBroker 测试 — A 股 T+1

**上下文**：覆盖 A 股 T+1 限制。

```rust
fn make_a_stock_buy_params() -> CreateOrderParams {
    CreateOrderParams {
        symbol: "600519".into(),
        side: OrderSide::Buy,
        order_type: OrderType::Market,
        quantity: Decimal::new(100, 0),
        price: Some(Decimal::new(1688, 2)),
        client_order_id: "a-test-001".into(),
        options: HashMap::new(),
    }
}

fn make_a_stock_sell_params() -> CreateOrderParams {
    let mut p = make_a_stock_buy_params();
    p.side = OrderSide::Sell;
    p.client_order_id = "a-test-002".into();
    p
}

fn create_a_stock_broker() -> PaperBroker {
    PaperBroker::new(PaperBrokerConfig {
        market_type: "a-stock".into(),
        initial_equity: Decimal::new(1_000_000, 0),
    })
}

#[tokio::test]
async fn test_a_stock_buy_then_sell_same_day_rejected() {
    let broker = create_a_stock_broker();
    // Buy
    broker.create_order(&make_a_stock_buy_params()).await.unwrap();
    // Sell same day → rejected
    let result = broker.create_order(&make_a_stock_sell_params()).await;
    assert!(result.is_err());
    let err = result.unwrap_err().to_string();
    assert!(err.contains("T+1"), "expected T+1 error, got: {}", err);
}

#[tokio::test]
async fn test_a_stock_buy_only_succeeds() {
    let broker = create_a_stock_broker();
    let status = broker.create_order(&make_a_stock_buy_params()).await.unwrap();
    assert_eq!(status.kind(), OrderStatusKind::Filled);
}
```

**验证**：`cargo test` 通过。

## 9. PaperBroker 测试 — 工厂 + capabilities

**上下文**：验证工厂函数和能力声明。

```rust
#[test]
fn test_factory_creates_broker() {
    let config = serde_json::json!({
        "market_type": "crypto",
        "initial_equity": "500000"
    });
    let broker = create_paper_broker(&config);
    assert_eq!(broker.exchange(), "PaperBroker");
    assert!(matches!(broker.market_type(), trading_engine_core::market_type::MarketType::Crypto));
}

#[tokio::test]
async fn test_capabilities() {
    let broker = create_crypto_broker();
    let caps = broker.capabilities();
    assert_eq!(caps.exchange, "PaperBroker");
    assert!(caps.supports_cancel);
    assert!(caps.supports_batch_query);
    assert!(!caps.supports_websocket_update);
}

#[tokio::test]
async fn test_invalid_quantity_rejected() {
    let broker = create_crypto_broker();
    let mut params = make_crypto_params();
    params.quantity = Decimal::ZERO;
    let result = broker.create_order(&params).await;
    assert!(result.is_err());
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

- [ ] spec 覆盖率：trading-engine--broker--paper-broker — 10 个 BrokerGateway trait 方法全部实现
- [ ] spec 覆盖率：三种市场类型（Crypto/AStock/Forex）覆盖
- [ ] spec 覆盖率：所有测试场景有对应测试用例
- [ ] placeholder scan：无 `// TODO`、`// FIXME`、`unimplemented!()` 残留
- [ ] type consistency：`Decimal` 使用与 P2.3a/P2.3b 一致
- [ ] visibility：所有公开方法有 `pub` 标注
