CREATE TABLE IF NOT EXISTS orders (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    client_order_id UUID        NOT NULL UNIQUE,
    symbol          VARCHAR(50) NOT NULL,
    side            VARCHAR(10) NOT NULL,
    order_type      VARCHAR(20) NOT NULL,
    quantity        NUMERIC(30,8) NOT NULL,
    price           NUMERIC(30,8),
    status_json     JSONB       NOT NULL,
    filled_qty      NUMERIC(30,8) NOT NULL DEFAULT 0,
    avg_price       NUMERIC(30,8),
    exchange_order_id VARCHAR(100),
    error_text      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
