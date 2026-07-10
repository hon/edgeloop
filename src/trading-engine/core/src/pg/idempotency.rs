use sqlx::PgPool;

/// 幂等键存储，用于检查 client_order_id 是否已使用。
pub struct IdempotencyStore {
    pool: PgPool,
}

impl IdempotencyStore {
    /// 创建 `IdempotencyStore` 实例。
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// 检查幂等键是否存在。
    pub async fn check(&self, client_order_id: uuid::Uuid) -> Result<bool, crate::Error> {
        let exists: Option<(bool,)> = sqlx::query_as(
            r#"SELECT EXISTS(SELECT 1 FROM idempotency_keys WHERE client_order_id = $1)"#
        )
        .bind(client_order_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(|e| crate::Error::Persistence(format!("check idempotency: {e}")))?;

        Ok(exists.is_some_and(|(b,)| b))
    }

    /// 注册幂等键（insert or ignore）。
    pub async fn register(
        &self,
        client_order_id: uuid::Uuid,
        order_id: uuid::Uuid,
    ) -> Result<(), crate::Error> {
        sqlx::query(
            r#"INSERT INTO idempotency_keys (client_order_id, order_id)
               VALUES ($1, $2)
               ON CONFLICT (client_order_id) DO NOTHING"#
        )
        .bind(client_order_id)
        .bind(order_id)
        .execute(&self.pool)
        .await
        .map_err(|e| crate::Error::Persistence(format!("register idempotency: {e}")))?;

        Ok(())
    }
}
