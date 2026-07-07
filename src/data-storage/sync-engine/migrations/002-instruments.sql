-- 002-instruments.sql: 标的元数据表
-- 幂等：使用 CREATE TABLE IF NOT EXISTS
-- 作为所有交易标的的统一元数据真相源，供盘前检查、交易记录等功能通过 UUID FK 引用

CREATE TABLE IF NOT EXISTS instruments (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exchange          VARCHAR(64)  NOT NULL,
    symbol            VARCHAR(64)  NOT NULL,
    market_type       VARCHAR(16)  NOT NULL CHECK (market_type IN ('crypto', 'a-stock')),
    instrument_type   VARCHAR(16)  NOT NULL CHECK (instrument_type IN ('spot', 'perpetual', 'future', 'option')),
    name              VARCHAR(256),
    status            VARCHAR(16)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'delisted')),
    metadata          JSONB        NOT NULL DEFAULT '{}',
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (exchange, symbol)
);
