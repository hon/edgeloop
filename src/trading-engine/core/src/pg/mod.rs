pub mod idempotency;
pub mod orders;

pub use idempotency::IdempotencyStore;
pub use orders::PgOrderStore;

/// 运行 sqlx 迁移，创建 orders 和 idempotency_keys 表。
pub async fn run_migrations(pool: &sqlx::PgPool) -> Result<(), sqlx::migrate::MigrateError> {
    sqlx::migrate!("./migrations").run(pool).await
}
