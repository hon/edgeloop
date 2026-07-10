use std::collections::HashMap;

use rust_decimal::Decimal;
use trading_engine_core::broker::paper::{create_paper_broker, PaperBroker, PaperBrokerConfig};
use trading_engine_core::broker::{BrokerGateway, ConnectConfig, CreateOrderParams};
use trading_engine_core::state::{OrderSide, OrderStatusKind, OrderType};

// ---------------------------------------------------------------------------
// 辅助函数
// ---------------------------------------------------------------------------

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

fn create_a_stock_broker() -> PaperBroker {
    PaperBroker::new(PaperBrokerConfig {
        market_type: "a-stock".into(),
        initial_equity: Decimal::new(1_000_000, 0),
    })
}

fn make_a_stock_buy_params() -> CreateOrderParams {
    CreateOrderParams {
        symbol: "600519".into(),
        side: OrderSide::Buy,
        order_type: OrderType::Market,
        quantity: Decimal::new(100, 0),
        price: Some(Decimal::new(1688, 2)),
        client_order_id: "a-buy-001".into(),
        options: HashMap::new(),
    }
}

fn make_a_stock_sell_params() -> CreateOrderParams {
    let mut p = make_a_stock_buy_params();
    p.side = OrderSide::Sell;
    p.client_order_id = "a-sell-001".into();
    p
}

// ---------------------------------------------------------------------------
// Task 7: 基础订单生命周期
// ---------------------------------------------------------------------------

#[tokio::test]
async fn test_connect_succeeds() {
    let broker = create_crypto_broker();
    let config = ConnectConfig {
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
    broker.create_order(&make_crypto_params()).await.unwrap();
    let result = broker.cancel_order("PB0000000001").await;
    assert!(result.is_ok(), "cancel should succeed: {:?}", result);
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

#[tokio::test]
async fn test_get_order_not_found() {
    let broker = create_crypto_broker();
    let result = broker.get_order("nonexistent").await;
    assert!(result.is_err());
}

#[tokio::test]
async fn test_get_orders_batch() {
    let broker = create_crypto_broker();
    broker.create_order(&make_crypto_params()).await.unwrap();
    let mut params2 = make_crypto_params();
    params2.client_order_id = "test-002".into();
    broker.create_order(&params2).await.unwrap();
    let result = broker
        .get_orders(&["PB0000000001", "PB0000000002", "nonexistent"])
        .await
        .unwrap();
    assert_eq!(result.len(), 2, "should include 2 of 3");
}

#[tokio::test]
async fn test_get_positions_after_buy() {
    let broker = create_crypto_broker();
    broker.create_order(&make_crypto_params()).await.unwrap();
    let positions = broker.get_positions(&["BTC-USDT"]).await.unwrap();
    assert_eq!(positions.len(), 1);
    assert_eq!(positions[0].symbol, "BTC-USDT");
    assert_eq!(positions[0].quantity, Decimal::new(1, 0));
}

#[tokio::test]
async fn test_get_account() {
    let broker = create_crypto_broker();
    let account = broker.get_account().await.unwrap();
    assert_eq!(account.total_equity, Decimal::new(1_000_000, 0));
    assert_eq!(account.cash_balance, Decimal::new(1_000_000, 0));
}

#[tokio::test]
async fn test_invalid_quantity_rejected() {
    let broker = create_crypto_broker();
    let mut params = make_crypto_params();
    params.quantity = Decimal::ZERO;
    let result = broker.create_order(&params).await;
    assert!(result.is_err());
}

// ---------------------------------------------------------------------------
// Task 8: A 股 T+1
// ---------------------------------------------------------------------------

#[tokio::test]
async fn test_a_stock_buy_then_sell_same_day_rejected() {
    let broker = create_a_stock_broker();
    broker.create_order(&make_a_stock_buy_params()).await.unwrap();
    let result = broker.create_order(&make_a_stock_sell_params()).await;
    assert!(result.is_err(), "T+1 should reject same-day sell");
    let err = result.unwrap_err().to_string();
    assert!(
        err.contains("T+1"),
        "expected T+1 error, got: {}",
        err
    );
}

#[tokio::test]
async fn test_a_stock_buy_only_succeeds() {
    let broker = create_a_stock_broker();
    let status = broker.create_order(&make_a_stock_buy_params()).await.unwrap();
    assert_eq!(status.kind(), OrderStatusKind::Filled);
}

// ---------------------------------------------------------------------------
// Task 9: 工厂 + capabilities
// ---------------------------------------------------------------------------

#[test]
fn test_factory_creates_crypto_broker() {
    let config = serde_json::json!({
        "market_type": "crypto",
        "initial_equity": "500000"
    });
    let broker = create_paper_broker(&config);
    assert_eq!(broker.exchange(), "PaperBroker");
    assert!(matches!(
        broker.market_type(),
        trading_engine_core::market_type::MarketType::Crypto
    ));
}

#[test]
fn test_factory_defaults_on_invalid_config() {
    let config = serde_json::json!({});
    let broker = create_paper_broker(&config);
    assert_eq!(broker.exchange(), "PaperBroker");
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
async fn test_forex_broker() {
    let broker = PaperBroker::new(PaperBrokerConfig {
        market_type: "forex".into(),
        initial_equity: Decimal::new(100_000, 0),
    });
    let params = CreateOrderParams {
        symbol: "EUR/USD".into(),
        side: OrderSide::Buy,
        order_type: OrderType::Market,
        quantity: Decimal::new(1000, 0),
        price: Some(Decimal::new(10500, 3)), // 1.0500
        client_order_id: "forex-001".into(),
        options: HashMap::new(),
    };
    let status = broker.create_order(&params).await.unwrap();
    assert_eq!(status.kind(), OrderStatusKind::Filled);
}
