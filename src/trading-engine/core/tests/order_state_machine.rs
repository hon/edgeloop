use trading_engine_core::engine::order_state_machine::{OrderEvent, OrderStateMachine};
use trading_engine_core::state::{OrderStatus, OrderStatusKind};
use rust_decimal_macros::dec;

// ── 合法转换 ──

#[test]
fn test_pending_to_submitted() {
    let mut sm = OrderStateMachine::new(OrderStatus::Pending);
    let result = sm
        .transition(OrderEvent::Submit {
            exchange_order_id: "EX1".into(),
        })
        .unwrap();
    assert_eq!(result.kind(), OrderStatusKind::Submitted);
    match result {
        OrderStatus::Submitted { exchange_order_id } => assert_eq!(exchange_order_id, "EX1"),
        _ => panic!("expected Submitted"),
    }
}

#[test]
fn test_pending_to_rejected() {
    let mut sm = OrderStateMachine::new(OrderStatus::Pending);
    let result = sm
        .transition(OrderEvent::Reject {
            reason: "risk check failed".into(),
            exchange_code: Some("30001".into()),
        })
        .unwrap();
    assert_eq!(result.kind(), OrderStatusKind::Rejected);
    match result {
        OrderStatus::Rejected {
            reason,
            exchange_code,
        } => {
            assert_eq!(reason, "risk check failed");
            assert_eq!(exchange_code, Some("30001".to_string()));
        }
        _ => panic!("expected Rejected"),
    }
}

#[test]
fn test_submitted_to_filled() {
    let mut sm = OrderStateMachine::new(OrderStatus::Submitted {
        exchange_order_id: "EX1".into(),
    });
    let result = sm
        .transition(OrderEvent::Fill {
            filled_qty: dec!(1.0),
            avg_price: dec!(50000),
        })
        .unwrap();
    assert_eq!(result.kind(), OrderStatusKind::Filled);
    match result {
        OrderStatus::Filled {
            filled_qty,
            avg_price,
        } => {
            assert_eq!(filled_qty, dec!(1.0));
            assert_eq!(avg_price, dec!(50000));
        }
        _ => panic!("expected Filled"),
    }
}

#[test]
fn test_submitted_to_partial_fill() {
    let mut sm = OrderStateMachine::new(OrderStatus::Submitted {
        exchange_order_id: "EX1".into(),
    });
    let result = sm
        .transition(OrderEvent::PartialFill {
            filled_qty: dec!(0.3),
            remaining_qty: dec!(0.7),
        })
        .unwrap();
    assert_eq!(result.kind(), OrderStatusKind::PartialFill);
    match result {
        OrderStatus::PartialFill {
            filled_qty,
            remaining_qty,
        } => {
            assert_eq!(filled_qty, dec!(0.3));
            assert_eq!(remaining_qty, dec!(0.7));
        }
        _ => panic!("expected PartialFill"),
    }
}

#[test]
fn test_submitted_to_cancelled() {
    let mut sm = OrderStateMachine::new(OrderStatus::Submitted {
        exchange_order_id: "EX1".into(),
    });
    let result = sm.transition(OrderEvent::Cancel).unwrap();
    assert_eq!(result.kind(), OrderStatusKind::Cancelled);
}

#[test]
fn test_submitted_to_expired() {
    let mut sm = OrderStateMachine::new(OrderStatus::Submitted {
        exchange_order_id: "EX1".into(),
    });
    let result = sm.transition(OrderEvent::Expire).unwrap();
    assert_eq!(result.kind(), OrderStatusKind::Expired);
}

#[test]
fn test_partial_fill_to_filled() {
    let mut sm = OrderStateMachine::new(OrderStatus::PartialFill {
        filled_qty: dec!(0.3),
        remaining_qty: dec!(0.7),
    });
    let result = sm
        .transition(OrderEvent::Fill {
            filled_qty: dec!(1.0),
            avg_price: dec!(50000),
        })
        .unwrap();
    assert_eq!(result.kind(), OrderStatusKind::Filled);
}

#[test]
fn test_partial_fill_to_cancelled() {
    let mut sm = OrderStateMachine::new(OrderStatus::PartialFill {
        filled_qty: dec!(0.3),
        remaining_qty: dec!(0.7),
    });
    let result = sm.transition(OrderEvent::Cancel).unwrap();
    assert_eq!(result.kind(), OrderStatusKind::Cancelled);
}

// ── 非法转换 ──

#[test]
fn test_filled_cannot_submit() {
    let mut sm = OrderStateMachine::new(OrderStatus::Filled {
        filled_qty: dec!(1.0),
        avg_price: dec!(50000),
    });
    let result = sm.transition(OrderEvent::Submit {
        exchange_order_id: "EX2".into(),
    });
    assert!(result.is_err());
    assert!(
        result.unwrap_err().to_string().contains("invalid transition"),
        "expected 'invalid transition' error"
    );
}

#[test]
fn test_cancelled_cannot_fill() {
    let mut sm = OrderStateMachine::new(OrderStatus::Cancelled);
    let result = sm.transition(OrderEvent::Fill {
        filled_qty: dec!(1.0),
        avg_price: dec!(50000),
    });
    assert!(result.is_err());
}

#[test]
fn test_rejected_cannot_cancel() {
    let mut sm = OrderStateMachine::new(OrderStatus::Rejected {
        reason: "bad".into(),
        exchange_code: None,
    });
    let result = sm.transition(OrderEvent::Cancel);
    assert!(result.is_err());
}

#[test]
fn test_expired_cannot_submit() {
    let mut sm = OrderStateMachine::new(OrderStatus::Expired);
    let result = sm.transition(OrderEvent::Submit {
        exchange_order_id: "EX3".into(),
    });
    assert!(result.is_err());
}

#[test]
fn test_pending_cannot_expire_directly() {
    let mut sm = OrderStateMachine::new(OrderStatus::Pending);
    let result = sm.transition(OrderEvent::Expire);
    assert!(result.is_err());
}

#[test]
fn test_pending_cannot_fill_directly() {
    let mut sm = OrderStateMachine::new(OrderStatus::Pending);
    let result = sm.transition(OrderEvent::Fill {
        filled_qty: dec!(1.0),
        avg_price: dec!(100),
    });
    assert!(result.is_err());
}

// ── is_terminal ──

#[test]
fn test_is_terminal() {
    let cases: [(OrderStatus, bool); 7] = [
        (OrderStatus::Pending, false),
        (
            OrderStatus::Submitted {
                exchange_order_id: "".into(),
            },
            false,
        ),
        (
            OrderStatus::PartialFill {
                filled_qty: dec!(0),
                remaining_qty: dec!(1),
            },
            false,
        ),
        (
            OrderStatus::Filled {
                filled_qty: dec!(1),
                avg_price: dec!(100),
            },
            true,
        ),
        (
            OrderStatus::Rejected {
                reason: "".into(),
                exchange_code: None,
            },
            true,
        ),
        (OrderStatus::Cancelled, true),
        (OrderStatus::Expired, true),
    ];
    for (status, expected) in cases {
        let sm = OrderStateMachine::new(status);
        assert_eq!(
            sm.is_terminal(),
            expected,
            "expected is_terminal={} for {:?}",
            expected,
            sm.current().kind()
        );
    }
}

// ── current ──

#[test]
fn test_current_after_transition() {
    let mut sm = OrderStateMachine::new(OrderStatus::Pending);
    assert_eq!(sm.current().kind(), OrderStatusKind::Pending);
    sm.transition(OrderEvent::Submit {
        exchange_order_id: "EX1".into(),
    })
    .unwrap();
    assert_eq!(sm.current().kind(), OrderStatusKind::Submitted);
}
