use trading_engine_core::broker::registry::BrokerRegistry;
use trading_engine_core::engine::OrderManager;
use trading_engine_core::server::TradingEngineService;
use trading_engine_core::pb::trading_engine_server::TradingEngine;

#[tokio::test]
async fn test_service_created_without_pg() {
    let mgr = OrderManager::new();
    let registry = BrokerRegistry::new();
    let service = TradingEngineService::new(mgr, registry, None);
    assert!(service.pool().is_none());
}

#[tokio::test]
async fn test_execute_order_via_service() {
    let mgr = OrderManager::new();
    let registry = BrokerRegistry::new();
    let service = TradingEngineService::new(mgr, registry, None);

    let request = tonic::Request::new(trading_engine_core::pb::ExecuteOrderRequest {
        exchange: "paper".into(),
        symbol: "BTC-USDT".into(),
        side: trading_engine_core::pb::OrderSide::Buy as i32,
        order_type: trading_engine_core::pb::OrderType::Market as i32,
        quantity: "0.01".into(),
        price: None,
        client_order_id: uuid::Uuid::new_v4().to_string(),
    });

    let response = service.execute_order(request).await;
    assert!(response.is_ok(), "execute_order should succeed: {:?}", response.err());

    let reply = response.unwrap().into_inner();
    assert_eq!(reply.client_order_id.len(), 36);
    // Status should be Pending (no broker connected to actually submit)
    assert_eq!(reply.status, trading_engine_core::pb::OrderStatus::Pending as i32);
}

#[tokio::test]
async fn test_get_order_not_found() {
    let mgr = OrderManager::new();
    let registry = BrokerRegistry::new();
    let service = TradingEngineService::new(mgr, registry, None);

    let request = tonic::Request::new(trading_engine_core::pb::GetOrderRequest {
        order_id: "nonexistent".into(),
    });

    let response = service.get_order(request).await;
    assert!(response.is_err(), "should return error for unknown order");
    assert_eq!(response.unwrap_err().code(), tonic::Code::NotFound);
}

#[tokio::test]
async fn test_get_positions_no_broker() {
    let mgr = OrderManager::new();
    let registry = BrokerRegistry::new();
    let service = TradingEngineService::new(mgr, registry, None);

    let request = tonic::Request::new(trading_engine_core::pb::GetPositionsRequest {
        exchange: "unknown".into(),
        symbols: vec![],
    });

    let response = service.get_positions(request).await;
    assert!(response.is_err(), "should fail for unknown exchange");
}
