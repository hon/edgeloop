use rust_decimal::Decimal;
use sqlx::PgPool;
use crate::state::OrderStatus;

/// 订单持久化存储。
pub struct PgOrderStore {
    pool: PgPool,
}

impl PgOrderStore {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// 保存订单到 orders 表，同时在 idempotency_keys 注册幂等键。
    pub async fn save_order(
        &self,
        client_order_id: uuid::Uuid,
        symbol: &str,
        side: &str,
        order_type: &str,
        quantity: Decimal,
        price: Option<Decimal>,
        status: &OrderStatus,
    ) -> Result<uuid::Uuid, crate::Error> {
        let status_json = serde_json::to_value(status)
            .map_err(|e| crate::Error::Persistence(format!("serialize status: {e}")))?;

        let mut tx = self.pool.begin().await
            .map_err(|e| crate::Error::Persistence(format!("begin tx: {e}")))?;

        let order_id: uuid::Uuid = sqlx::query_scalar(
            r#"INSERT INTO orders (client_order_id, symbol, side, order_type, quantity, price, status_json)
               VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
               RETURNING id"#
        )
        .bind(client_order_id)
        .bind(symbol)
        .bind(side)
        .bind(order_type)
        .bind(quantity)
        .bind(price)
        .bind(&status_json)
        .fetch_one(&mut *tx)
        .await
        .map_err(|e| crate::Error::Persistence(format!("insert order: {e}")))?;

        sqlx::query(
            r#"INSERT INTO idempotency_keys (client_order_id, order_id)
               VALUES ($1, $2)"#
        )
        .bind(client_order_id)
        .bind(order_id)
        .execute(&mut *tx)
        .await
        .map_err(|e| crate::Error::Persistence(format!("insert idempotency: {e}")))?;

        tx.commit().await
            .map_err(|e| crate::Error::Persistence(format!("commit tx: {e}")))?;

        Ok(order_id)
    }

    /// 更新订单状态。
    pub async fn update_status(
        &self,
        client_order_id: uuid::Uuid,
        status: &OrderStatus,
        filled_qty: Option<Decimal>,
        avg_price: Option<Decimal>,
        exchange_order_id: Option<&str>,
        error_text: Option<&str>,
    ) -> Result<(), crate::Error> {
        let status_json = serde_json::to_value(status)
            .map_err(|e| crate::Error::Persistence(format!("serialize status: {e}")))?;

        sqlx::query(
            r#"UPDATE orders SET
                status_json = $1::jsonb,
                filled_qty = COALESCE($2, filled_qty),
                avg_price = COALESCE($3, avg_price),
                exchange_order_id = COALESCE($4, exchange_order_id),
                error_text = COALESCE($5, error_text),
                updated_at = now()
               WHERE client_order_id = $6"#
        )
        .bind(&status_json)
        .bind(filled_qty)
        .bind(avg_price)
        .bind(exchange_order_id)
        .bind(error_text)
        .bind(client_order_id)
        .execute(&self.pool)
        .await
        .map_err(|e| crate::Error::Persistence(format!("update order: {e}")))?;

        Ok(())
    }

    /// 加载单个订单状态。
    pub async fn load_order(&self, client_order_id: uuid::Uuid) -> Result<Option<OrderStatus>, crate::Error> {
        let row: Option<(serde_json::Value,)> = sqlx::query_as(
            r#"SELECT status_json FROM orders WHERE client_order_id = $1"#
        )
        .bind(client_order_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(|e| crate::Error::Persistence(format!("load order: {e}")))?;

        match row {
            Some((json,)) => {
                let status: OrderStatus = serde_json::from_value(json)
                    .map_err(|e| crate::Error::Persistence(format!("deserialize status: {e}")))?;
                Ok(Some(status))
            }
            None => Ok(None),
        }
    }

    /// 加载所有非终态订单（用于崩溃恢复）。
    pub async fn load_non_terminal_orders(&self) -> Result<Vec<(uuid::Uuid, String, OrderStatus)>, crate::Error> {
        #[derive(sqlx::FromRow)]
        struct OrderRow {
            client_order_id: uuid::Uuid,
            symbol: String,
            status_json: serde_json::Value,
        }

        let rows: Vec<OrderRow> = sqlx::query_as::<_, OrderRow>(
            r#"SELECT client_order_id, symbol, status_json FROM orders"#
        )
        .fetch_all(&self.pool)
        .await
        .map_err(|e| crate::Error::Persistence(format!("load non-terminal: {e}")))?;

        let mut result = Vec::new();
        for row in rows {
            let status: OrderStatus = serde_json::from_value(row.status_json)
                .map_err(|e| crate::Error::Persistence(format!("deserialize status: {e}")))?;
            if !status.is_terminal() {
                result.push((row.client_order_id, row.symbol, status));
            }
        }
        Ok(result)
    }
}
