CREATE TABLE IF NOT EXISTS idempotency_keys (
    client_order_id UUID        PRIMARY KEY,
    order_id        UUID        NOT NULL REFERENCES orders(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
