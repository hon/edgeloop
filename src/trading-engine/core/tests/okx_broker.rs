//! OkxBroker 集成测试。
//!
//! 使用 wiremock 模拟 OKX REST API 响应，验证 BrokerGateway trait 的 7 个方法。
//! 不依赖真实网络——所有 HTTP 交互在本地 mock server 上完成。

use trading_engine_core::broker::okx::{OkxAuth, OkxBroker, OkxBrokerConfig};
use trading_engine_core::broker::{BrokerGateway, ConnectConfig};
use trading_engine_core::state::{CreateOrderParams, OrderSide, OrderType, OrderStatus};
use wiremock::{Mock, MockServer, ResponseTemplate};
use wiremock::matchers::{method, path};

// ── Helpers ──

fn test_config(base_url: &str) -> OkxBrokerConfig {
    OkxBrokerConfig {
        api_key: "test-api-key".to_string(),
        secret_key: "test-secret-key".to_string(),
        passphrase: "test-passphrase".to_string(),
        base_url: base_url.trim_end_matches('/').to_string(),
        symbols: vec!["BTC-USDT-SWAP".to_string()],
    }
}

fn okx_success_response(data: serde_json::Value) -> serde_json::Value {
    serde_json::json!({
        "code": "0",
        "msg": "",
        "data": [data]
    })
}

fn default_order_params() -> CreateOrderParams {
    CreateOrderParams {
        symbol: "BTC-USDT-SWAP".to_string(),
        side: OrderSide::Buy,
        order_type: OrderType::Market,
        quantity: rust_decimal::Decimal::new(100, 2),
        price: None,
        client_order_id: "test-client-001".to_string(),
        options: std::collections::HashMap::new(),
    }
}

// ============================================================================
// OkxAuth 单元测试
// ============================================================================

#[tokio::test]
async fn test_auth_sign_known_vector() {
    let auth = OkxAuth::new(
        "api-key".to_string(),
        "E65791902180E9EF4510DB6A77F6EBAE".to_string(),
        "passphrase".to_string(),
    );

    // 测试已知向量：timestamp + method + path + body
    let ts = "2023-01-01T00:00:00.000Z";
    let method = "GET";
    let path = "/api/v5/account/balance";
    let body = "";
    let signature = auth.sign(ts, method, path, body);

    // 验证签名是 Base64 编码的 HMAC-SHA256（非空且不含非法字符）
    assert!(!signature.is_empty(), "signature should not be empty");
    assert!(
        signature.chars().all(|c| c.is_ascii_alphanumeric() || c == '+' || c == '/' || c == '='),
        "signature should be valid Base64: {}",
        signature
    );
}

#[tokio::test]
async fn test_auth_different_bodies_produce_different_signatures() {
    let auth = OkxAuth::new(
        "api-key".to_string(),
        "secret".to_string(),
        "passphrase".to_string(),
    );

    let ts = "2023-01-01T00:00:00.000Z";
    let sig1 = auth.sign(ts, "POST", "/api/v5/trade/order", r#"{"instId":"BTC-USDT"}"#);
    let sig2 = auth.sign(ts, "POST", "/api/v5/trade/order", r#"{"instId":"ETH-USDT"}"#);

    assert_ne!(sig1, sig2, "different bodies should produce different signatures");
}

#[tokio::test]
async fn test_auth_get_and_post_different_signatures() {
    let auth = OkxAuth::new(
        "api-key".to_string(),
        "secret".to_string(),
        "passphrase".to_string(),
    );

    let ts = "2023-01-01T00:00:00.000Z";
    let sig_get = auth.sign(ts, "GET", "/api/v5/account/balance", "");
    let sig_post = auth.sign(ts, "POST", "/api/v5/trade/order", r#"{}"#);

    assert_ne!(sig_get, sig_post, "GET and POST should produce different signatures");
}

// ============================================================================
// OkxBroker 集成测试（wiremock）
// ============================================================================

#[tokio::test]
async fn test_connect_success() {
    let mock_server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/api/v5/account/balance"))
        .respond_with(ResponseTemplate::new(200).set_body_json(okx_success_response(
            serde_json::json!({"totalEq": "100000.00"}),
        )))
        .mount(&mock_server)
        .await;

    let broker = OkxBroker::new(test_config(&mock_server.uri()));
    let result = broker.connect(&ConnectConfig {
        api_key: None,
        secret_key: None,
        base_url: None,
        extra: std::collections::HashMap::new(),
    }).await;

    assert!(result.is_ok(), "connect should succeed: {:?}", result);
}

#[tokio::test]
async fn test_connect_fails_on_bad_credentials() {
    let mock_server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/api/v5/account/balance"))
        .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
            "code": "50100",
            "msg": "Invalid API Key"
        })))
        .mount(&mock_server)
        .await;

    let broker = OkxBroker::new(test_config(&mock_server.uri()));
    let result = broker.connect(&ConnectConfig {
        api_key: None,
        secret_key: None,
        base_url: None,
        extra: std::collections::HashMap::new(),
    }).await;

    assert!(result.is_err(), "connect should fail with bad credentials");
}

#[tokio::test]
async fn test_create_market_order_success() {
    let mock_server = MockServer::start().await;

    // Mock POST /api/v5/trade/order
    Mock::given(method("POST"))
        .and(path("/api/v5/trade/order"))
        .respond_with(ResponseTemplate::new(200).set_body_json(okx_success_response(
            serde_json::json!({
                "ordId": "12345",
                "clOrdId": "test-client-001",
                "state": "live"
            }),
        )))
        .mount(&mock_server)
        .await;

    let broker = OkxBroker::new(test_config(&mock_server.uri()));
    let result = broker.create_order(&default_order_params()).await;

    assert!(result.is_ok(), "create_order should succeed: {:?}", result);
    let status = result.unwrap();
    assert_eq!(status.kind(), trading_engine_core::state::OrderStatusKind::Submitted);
}

#[tokio::test]
async fn test_create_order_rejected() {
    let mock_server = MockServer::start().await;

    Mock::given(method("POST"))
        .and(path("/api/v5/trade/order"))
        .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
            "code": "51000",
            "msg": "Insufficient margin"
        })))
        .mount(&mock_server)
        .await;

    let broker = OkxBroker::new(test_config(&mock_server.uri()));
    let result = broker.create_order(&default_order_params()).await;

    assert!(result.is_err(), "create_order should reject: {:?}", result);
    let err = result.unwrap_err();
    let err_str = err.to_string();
    assert!(err_str.contains("51000") || err_str.contains("Insufficient"), "error should mention OKX code: {}", err_str);
}

#[tokio::test]
async fn test_cancel_order_success() {
    let mock_server = MockServer::start().await;

    Mock::given(method("POST"))
        .and(path("/api/v5/trade/cancel-order"))
        .respond_with(ResponseTemplate::new(200).set_body_json(okx_success_response(
            serde_json::json!({"ordId": "12345"}),
        )))
        .mount(&mock_server)
        .await;

    let broker = OkxBroker::new(test_config(&mock_server.uri()));
    let result = broker.cancel_order("12345").await;

    assert!(result.is_ok(), "cancel_order should succeed: {:?}", result);
}

#[tokio::test]
async fn test_get_order_filled() {
    let mock_server = MockServer::start().await;

    Mock::given(method("GET"))
        .and(path("/api/v5/trade/order"))
        .respond_with(ResponseTemplate::new(200).set_body_json(okx_success_response(
            serde_json::json!({
                "ordId": "12345",
                "state": "filled"
            }),
        )))
        .mount(&mock_server)
        .await;

    let broker = OkxBroker::new(test_config(&mock_server.uri()));
    let result = broker.get_order("12345").await;

    assert!(result.is_ok(), "get_order should succeed: {:?}", result);
    let status = result.unwrap();
    assert_eq!(status.kind(), trading_engine_core::state::OrderStatusKind::Filled);
}

#[tokio::test]
async fn test_get_order_not_found() {
    let mock_server = MockServer::start().await;

    Mock::given(method("GET"))
        .and(path("/api/v5/trade/order"))
        .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
            "code": "0",
            "msg": "",
            "data": []
        })))
        .mount(&mock_server)
        .await;

    let broker = OkxBroker::new(test_config(&mock_server.uri()));
    let result = broker.get_order("nonexistent").await;

    assert!(result.is_err(), "get_order should fail for non-existent order");
}

#[tokio::test]
async fn test_get_positions() {
    let mock_server = MockServer::start().await;

    Mock::given(method("GET"))
        .and(path("/api/v5/account/positions"))
        .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
            "code": "0",
            "msg": "",
            "data": [
                {
                    "instId": "BTC-USDT-SWAP",
                    "pos": "1",
                    "imr": "5000.00"
                }
            ]
        })))
        .mount(&mock_server)
        .await;

    let broker = OkxBroker::new(test_config(&mock_server.uri()));
    let result = broker.get_positions(&[]).await;

    assert!(result.is_ok(), "get_positions should succeed: {:?}", result);
    let positions = result.unwrap();
    assert_eq!(positions.len(), 1, "should have 1 position");
    assert_eq!(positions[0].symbol, "BTC-USDT-SWAP");
}

#[tokio::test]
async fn test_get_account() {
    let mock_server = MockServer::start().await;

    Mock::given(method("GET"))
        .and(path("/api/v5/account/balance"))
        .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
            "code": "0",
            "msg": "",
            "data": [
                {
                    "totalEq": "100000.00"
                }
            ]
        })))
        .mount(&mock_server)
        .await;

    let broker = OkxBroker::new(test_config(&mock_server.uri()));
    let result = broker.get_account().await;

    assert!(result.is_ok(), "get_account should succeed: {:?}", result);
    let account = result.unwrap();
    assert!(account.total_equity > rust_decimal::Decimal::ZERO, "equity should be positive");
}

#[tokio::test]
async fn test_exchange_name() {
    let broker = OkxBroker::new(test_config("http://localhost:9999"));
    assert_eq!(broker.exchange(), "OKX");
}

#[tokio::test]
async fn test_capabilities() {
    let broker = OkxBroker::new(test_config("http://localhost:9999"));
    let caps = broker.capabilities();
    assert_eq!(caps.exchange, "OKX");
    assert!(caps.supports_cancel);
    assert!(!caps.supports_websocket_update);
}
