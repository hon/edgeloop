use rust_decimal::Decimal;
use sqlx::PgPool;
use trading_engine_core::pg::{IdempotencyStore, PgOrderStore, run_migrations};
use trading_engine_core::state::OrderStatus;

/// 从 DATABASE_URL 环境变量创建连接池，未设置时跳过测试。
async fn maybe_pool() -> Option<PgPool> {
    let url = std::env::var("DATABASE_URL").ok()?;
    PgPool::connect(&url).await.ok()
}

async fn init_db(pool: &PgPool) {
    run_migrations(pool).await.expect("migrations should succeed");
    // 清理可能残留的数据
    sqlx::query("DELETE FROM idempotency_keys").execute(pool).await.ok();
    sqlx::query("DELETE FROM orders").execute(pool).await.ok();
}

#[tokio::test]
async fn test_pg_order_store_save_and_load() {
    let pool = maybe_pool().await;
    if pool.is_none() {
        eprintln!("skipping pg test: DATABASE_URL not set");
        return;
    }
    let pool = pool.unwrap();
    init_db(&pool).await;

    let store = PgOrderStore::new(pool.clone());
    let cid = uuid::Uuid::new_v4();
    let status = OrderStatus::Pending;

    let order_id = store
        .save_order(cid, "BTC-USDT", "Buy", "Market", Decimal::new(100, 2), None, &status)
        .await
        .expect("save_order should succeed");

    let loaded = store.load_order(cid).await.expect("load_order should succeed");
    assert!(loaded.is_some());
    assert_eq!(loaded.unwrap().kind(), status.kind());
    // order_id 是 auto-generated UUID
    assert_ne!(order_id, uuid::Uuid::nil());
}

#[tokio::test]
async fn test_pg_order_store_update_status() {
    let pool = maybe_pool().await;
    if pool.is_none() {
        eprintln!("skipping pg test: DATABASE_URL not set");
        return;
    }
    let pool = pool.unwrap();
    init_db(&pool).await;

    let store = PgOrderStore::new(pool.clone());
    let cid = uuid::Uuid::new_v4();

    store
        .save_order(cid, "ETH-USDT", "Sell", "Limit", Decimal::new(1, 0), Some(Decimal::new(2000, 0)), &OrderStatus::Pending)
        .await
        .expect("save should succeed");

    let new_status = OrderStatus::Rejected {
        reason: "test reject".into(),
        exchange_code: None,
    };
    store.update_status(cid, &new_status, None, None, None, Some("test")).await.expect("update should succeed");

    let loaded = store.load_order(cid).await.expect("load should succeed");
    assert!(loaded.is_some());
    assert_eq!(loaded.unwrap().kind(), new_status.kind());
}

#[tokio::test]
async fn test_pg_order_store_load_non_terminal() {
    let pool = maybe_pool().await;
    if pool.is_none() {
        eprintln!("skipping pg test: DATABASE_URL not set");
        return;
    }
    let pool = pool.unwrap();
    init_db(&pool).await;

    let store = PgOrderStore::new(pool.clone());
    let cid1 = uuid::Uuid::new_v4();
    let cid2 = uuid::Uuid::new_v4();

    // 两个非终态订单
    store.save_order(cid1, "BTC-USDT", "Buy", "Market", Decimal::ZERO, None, &OrderStatus::Pending).await.unwrap();
    store.save_order(cid2, "ETH-USDT", "Sell", "Market", Decimal::ZERO, None, &OrderStatus::Pending).await.unwrap();

    let non_terminal = store.load_non_terminal_orders().await.expect("load non-terminal should succeed");
    // 至少包含我们刚插入的 2 条
    assert!(non_terminal.len() >= 2, "expected at least 2 non-terminal orders, got {}", non_terminal.len());
}

#[tokio::test]
async fn test_idempotency_store_check_and_register() {
    let pool = maybe_pool().await;
    if pool.is_none() {
        eprintln!("skipping pg test: DATABASE_URL not set");
        return;
    }
    let pool = pool.unwrap();
    init_db(&pool).await;

    let store = IdempotencyStore::new(pool.clone());
    let cid = uuid::Uuid::new_v4();
    let order_id = uuid::Uuid::new_v4();

    // 初始不存在
    let exists = store.check(cid).await.expect("check should succeed");
    assert!(!exists, "new key should not exist");

    // 注册
    store.register(cid, order_id).await.expect("register should succeed");

    // 现在应存在
    let exists = store.check(cid).await.expect("check should succeed");
    assert!(exists, "registered key should exist");
}

#[tokio::test]
async fn test_idempotency_store_detect_duplicate() {
    let pool = maybe_pool().await;
    if pool.is_none() {
        eprintln!("skipping pg test: DATABASE_URL not set");
        return;
    }
    let pool = pool.unwrap();
    init_db(&pool).await;

    // 用 PgOrderStore.save_order 注册幂等键（内部包含了 idempotency 注册）
    let order_store = PgOrderStore::new(pool.clone());
    let idem_store = IdempotencyStore::new(pool.clone());
    let cid = uuid::Uuid::new_v4();

    // 第一次保存（成功）
    order_store.save_order(cid, "BTC-USDT", "Buy", "Market", Decimal::ZERO, None, &OrderStatus::Pending).await.unwrap();

    // 幂等检查应返回 true
    let exists = idem_store.check(cid).await.expect("check should succeed");
    assert!(exists, "idempotency key should exist after save_order");
}
