use trading_engine_core::engine::OrderManager;
use trading_engine_core::state::{CreateOrderParams, OrderSide, OrderType, OrderStatusKind};
use rust_decimal::Decimal;
use std::collections::HashMap;

fn make_params() -> CreateOrderParams {
    CreateOrderParams {
        symbol: "BTC-USDT".into(),
        side: OrderSide::Buy,
        order_type: OrderType::Market,
        quantity: Decimal::new(100, 2),
        price: None,
        client_order_id: String::new(),
        options: HashMap::new(),
    }
}

// ── submit_order ──

#[test]
fn test_submit_order_returns_uuid() {
    let mut mgr = OrderManager::new();
    let id = mgr.submit_order(&make_params());
    assert_eq!(id.len(), 36, "UUID v4 should be 36 chars");
    assert_eq!(id.chars().filter(|&c| c == '-').count(), 4);
}

#[test]
fn test_submit_orders_have_unique_ids() {
    let mut mgr = OrderManager::new();
    let id1 = mgr.submit_order(&make_params());
    let id2 = mgr.submit_order(&make_params());
    assert_ne!(id1, id2);
}

// ── execute_order ──

#[tokio::test]
async fn test_execute_order_returns_status() {
    let mut mgr = OrderManager::new();
    let result = mgr.execute_order(&make_params()).await;
    assert!(result.is_ok());
    assert_eq!(result.unwrap().kind(), OrderStatusKind::Pending);
}

// ── get_order ──

#[test]
fn test_get_order_after_submit() {
    let mut mgr = OrderManager::new();
    let id = mgr.submit_order(&make_params());
    let status = mgr.get_order(&id);
    assert!(status.is_some());
    assert_eq!(status.unwrap().kind(), OrderStatusKind::Pending);
}

#[test]
fn test_get_nonexistent_order() {
    let mgr = OrderManager::new();
    assert!(mgr.get_order("nonexistent-uuid-123456").is_none());
}

// ── active_orders ──

#[test]
fn test_active_orders_returns_all_pending() {
    let mut mgr = OrderManager::new();
    let id1 = mgr.submit_order(&make_params());
    let id2 = mgr.submit_order(&make_params());
    let active = mgr.active_orders();
    assert_eq!(active.len(), 2);
    let ids: Vec<&str> = active.iter().map(|(id, _)| *id).collect();
    assert!(ids.contains(&id1.as_str()));
    assert!(ids.contains(&id2.as_str()));
}

// ── execute_order → get_order ──

#[tokio::test]
async fn test_execute_then_get_order() {
    let mut mgr = OrderManager::new();
    let result = mgr.execute_order(&make_params()).await;
    assert!(result.is_ok());
    // execute_order generates a UUID internally; we can check total count
    assert_eq!(mgr.active_orders().len(), 1);
}

// ── reject_order (Pending → Rejected) ──

#[tokio::test]
async fn test_reject_pending_order() {
    let mut mgr = OrderManager::new();
    let id = mgr.submit_order(&make_params());
    mgr.reject_order(&id, "insufficient balance".into(), None)
        .await
        .unwrap();
    assert_eq!(
        mgr.get_order(&id).unwrap().kind(),
        OrderStatusKind::Rejected
    );
}

// ── expire_order (Pending → Err) ──

#[tokio::test]
async fn test_expire_pending_order_fails() {
    let mut mgr = OrderManager::new();
    let id = mgr.submit_order(&make_params());
    let result = mgr.expire_order(&id).await;
    assert!(result.is_err(), "cannot expire a Pending order");
}

// ── cancel_order (Pending → ?) ──

#[tokio::test]
async fn test_cancel_pending_order_fails() {
    let mut mgr = OrderManager::new();
    let id = mgr.submit_order(&make_params());
    let result = mgr.cancel_order(&id).await;
    assert!(result.is_err(), "cannot cancel a Pending order directly");
}

// ── update on nonexistent order ──

#[tokio::test]
async fn test_update_nonexistent_order_returns_error() {
    let mut mgr = OrderManager::new();
    let result = mgr
        .update_fill("no-such-order", Decimal::new(1, 0), Decimal::ZERO)
        .await;
    assert!(result.is_err());
    assert!(result.unwrap_err().to_string().contains("order not found"));
}

// ── active_orders after terminal ──

#[tokio::test]
async fn test_active_orders_excludes_terminal() {
    let mut mgr = OrderManager::new();
    let id1 = mgr.submit_order(&make_params());
    let id2 = mgr.submit_order(&make_params());
    mgr.reject_order(&id1, "risk".into(), None).await.unwrap();
    let active = mgr.active_orders();
    assert_eq!(active.len(), 1);
    assert_eq!(active[0].0, id2.as_str());
}

// ── recover without PG ──

#[tokio::test]
async fn test_recover_without_pg_returns_zero() {
    let mut mgr = OrderManager::new();
    let count = mgr.recover().await.unwrap();
    assert_eq!(count, 0);
}

// ── pool() without PG ──

#[test]
fn test_pool_without_pg_returns_none() {
    let mgr = OrderManager::new();
    assert!(mgr.pool().is_none());
}
