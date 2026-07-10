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
    // UUID format: 8-4-4-4-12
    assert_eq!(id.chars().filter(|&c| c == '-').count(), 4);
}

#[test]
fn test_submit_orders_have_unique_ids() {
    let mut mgr = OrderManager::new();
    let id1 = mgr.submit_order(&make_params());
    let id2 = mgr.submit_order(&make_params());
    assert_ne!(id1, id2);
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

// ── reject_order (Pending → Rejected) ──

#[test]
fn test_reject_pending_order() {
    let mut mgr = OrderManager::new();
    let id = mgr.submit_order(&make_params());
    mgr.reject_order(&id, "insufficient balance".into(), None)
        .unwrap();
    assert_eq!(
        mgr.get_order(&id).unwrap().kind(),
        OrderStatusKind::Rejected
    );
}

// ── expire_order (Pending → Err) ──

#[test]
fn test_expire_pending_order_fails() {
    let mut mgr = OrderManager::new();
    let id = mgr.submit_order(&make_params());
    let result = mgr.expire_order(&id);
    assert!(result.is_err(), "cannot expire a Pending order");
}

// ── cancel_order (Pending → ?) ──
// Pending→Cancel is not a valid transition, so cancel should fail on Pending

#[test]
fn test_cancel_pending_order_fails() {
    let mut mgr = OrderManager::new();
    let id = mgr.submit_order(&make_params());
    let result = mgr.cancel_order(&id);
    assert!(result.is_err(), "cannot cancel a Pending order directly");
}

// ── update on nonexistent order ──

#[test]
fn test_update_nonexistent_order_returns_error() {
    let mut mgr = OrderManager::new();
    let result = mgr.update_fill("no-such-order", Decimal::new(1, 0), Decimal::ZERO);
    assert!(result.is_err());
    assert!(result.unwrap_err().to_string().contains("order not found"));
}

// ── active_orders after terminal ──

#[test]
fn test_active_orders_excludes_terminal() {
    let mut mgr = OrderManager::new();
    let id1 = mgr.submit_order(&make_params());
    let id2 = mgr.submit_order(&make_params());
    // Reject id1
    mgr.reject_order(&id1, "risk".into(), None).unwrap();
    let active = mgr.active_orders();
    assert_eq!(active.len(), 1);
    assert_eq!(active[0].0, id2.as_str());
}
