-- 001-init.sql: PostgreSQL + TimescaleDB 初始 schema
-- Phase 0: 对应 DuckDB SCHEMA_SQL 的 PG 方言版本
-- 幂等：所有 CREATE 使用 IF NOT EXISTS

-- 启用 TimescaleDB 扩展
CREATE EXTENSION IF NOT EXISTS timescaledb;

-- ============================================================
-- 1. kline_crypto (Hypertable — 加密货币 K 线)
-- ============================================================
CREATE TABLE IF NOT EXISTS kline_crypto (
    exchange         VARCHAR NOT NULL,
    symbol           VARCHAR NOT NULL,
    "interval"       VARCHAR NOT NULL,
    timestamp_start  BIGINT  NOT NULL,
    open             DOUBLE PRECISION NOT NULL,
    high             DOUBLE PRECISION NOT NULL,
    low              DOUBLE PRECISION NOT NULL,
    close            DOUBLE PRECISION NOT NULL,
    volume           DOUBLE PRECISION NOT NULL,
    quote_volume     DOUBLE PRECISION DEFAULT 0,
    trades_count     BIGINT  DEFAULT 0,
    taker_buy_volume DOUBLE PRECISION DEFAULT 0,
    taker_buy_quote  DOUBLE PRECISION DEFAULT 0,
    open_interest    DOUBLE PRECISION DEFAULT 0,
    is_complete      BOOLEAN DEFAULT TRUE,
    fetched_at       TIMESTAMPTZ DEFAULT now(),
    UNIQUE (exchange, symbol, "interval", timestamp_start)
);

SELECT create_hypertable('kline_crypto', 'timestamp_start',
    chunk_time_interval => 86400000::bigint * 30,
    if_not_exists => TRUE);

-- ============================================================
-- 2. kline_a (Hypertable — A 股 K 线)
-- ============================================================
CREATE TABLE IF NOT EXISTS kline_a (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'TICKFLOW',
    "interval"      VARCHAR         NOT NULL,
    date_closed     DATE            NOT NULL,
    open            DECIMAL(20,4)   NOT NULL,
    high            DECIMAL(20,4)   NOT NULL,
    low             DECIMAL(20,4)   NOT NULL,
    close           DECIMAL(20,4)   NOT NULL,
    volume          BIGINT          NOT NULL,
    amount          DECIMAL(28,4)   DEFAULT 0,
    adjust_flag     VARCHAR         NOT NULL DEFAULT 'none',
    change_ratio    DECIMAL(12,4),
    turnover_rate   DECIMAL(12,4),
    trade_days      BIGINT,
    fetched_at      TIMESTAMPTZ     DEFAULT now(),
    UNIQUE (instrument_id, "interval", date_closed, adjust_flag, data_source)
);

SELECT create_hypertable('kline_a', 'date_closed',
    chunk_time_interval => INTERVAL '1 month',
    if_not_exists => TRUE);

-- ============================================================
-- 3. adjust_factor_a (Hypertable — A 股复权因子)
-- ============================================================
CREATE TABLE IF NOT EXISTS adjust_factor_a (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'TICKFLOW',
    date            DATE            NOT NULL,
    adj_factor      DECIMAL(20,8)   NOT NULL,
    UNIQUE (instrument_id, date, data_source)
);

SELECT create_hypertable('adjust_factor_a', 'date',
    chunk_time_interval => INTERVAL '1 year',
    if_not_exists => TRUE);

-- ============================================================
-- 4. stock_info (普通表 — 股票基本信息)
-- ============================================================
CREATE TABLE IF NOT EXISTS stock_info (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'TICKFLOW',
    stock_name      VARCHAR,
    list_date       DATE,
    delist_date     DATE,
    market          VARCHAR,
    industry        VARCHAR,
    status          VARCHAR,
    PRIMARY KEY (instrument_id, data_source)
);

-- ============================================================
-- 5. pytdx_financial (Hypertable — 财务数据)
-- ============================================================
CREATE TABLE IF NOT EXISTS pytdx_financial (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'PYTDX',
    report_date     DATE            NOT NULL,
    eps             DECIMAL(10,4),
    roe             DECIMAL(10,4),
    profit_yoy      DECIMAL(10,4),
    gross_margin    DECIMAL(10,4),
    debt_ratio      DECIMAL(10,4),
    UNIQUE (instrument_id, report_date)
);

SELECT create_hypertable('pytdx_financial', 'report_date',
    chunk_time_interval => INTERVAL '1 year',
    if_not_exists => TRUE);

-- ============================================================
-- 6. pytdx_xdxr (Hypertable — 除权除息)
-- ============================================================
CREATE TABLE IF NOT EXISTS pytdx_xdxr (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'PYTDX',
    ex_date         DATE            NOT NULL,
    category        VARCHAR,
    fenghong_before DECIMAL(10,4),
    fenghong_after  DECIMAL(10,4),
    UNIQUE (instrument_id, ex_date, category)
);

SELECT create_hypertable('pytdx_xdxr', 'ex_date',
    chunk_time_interval => INTERVAL '1 year',
    if_not_exists => TRUE);

-- ============================================================
-- 7. pytdx_category (普通表 — 行业分类)
-- ============================================================
CREATE TABLE IF NOT EXISTS pytdx_category (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'PYTDX',
    category_name   VARCHAR         NOT NULL,
    category_type   VARCHAR         NOT NULL DEFAULT 'industry',
    UNIQUE (instrument_id, category_name, category_type)
);

-- ============================================================
-- 8. exchanges (普通表 — 交易所/交易商元信息)
-- ============================================================
CREATE TABLE IF NOT EXISTS exchanges (
    exchange_id  VARCHAR(32)   NOT NULL PRIMARY KEY,
    name         VARCHAR(128)  NOT NULL,
    market_type  VARCHAR(16)   NOT NULL CHECK (market_type IN ('crypto', 'stock', 'forex', 'futures')),
    status       VARCHAR(16)   NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'maintenance')),
    timezone     VARCHAR(64)   NOT NULL DEFAULT 'UTC',
    maker_fee    DECIMAL(6,4)  NOT NULL DEFAULT 0,
    taker_fee    DECIMAL(6,4)  NOT NULL DEFAULT 0,
    metadata     JSONB         NOT NULL DEFAULT '{}',
    created_at   TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- ============================================================
-- 9. market_sessions (普通表 — 交易时段)
-- ============================================================
CREATE TABLE IF NOT EXISTS market_sessions (
    session_id    SERIAL       NOT NULL PRIMARY KEY,
    exchange_id   VARCHAR(32)  NOT NULL REFERENCES exchanges(exchange_id),
    session_type  VARCHAR(32)  NOT NULL
        CHECK (session_type IN ('main', 'pre', 'after', 'night')),
    open_time     TIME         NOT NULL,
    close_time    TIME         NOT NULL,
    days_mask     VARCHAR(32)  NOT NULL DEFAULT 'MON-SUN',
    UNIQUE (exchange_id, session_type)
);

-- ============================================================
-- 10. market_calendar (普通表 — 交易日历)
-- ============================================================
CREATE TABLE IF NOT EXISTS market_calendar (
    id           SERIAL      NOT NULL PRIMARY KEY,
    market_type  VARCHAR(16) NOT NULL,
    date         DATE        NOT NULL,
    is_open      BOOLEAN     NOT NULL,
    note         TEXT,
    UNIQUE (market_type, date)
);

-- ============================================================
-- 11. strategies (普通表 — 策略元信息)
-- ============================================================
CREATE TABLE IF NOT EXISTS strategies (
    strategy_id      VARCHAR(128) NOT NULL PRIMARY KEY,
    user_id          UUID         NOT NULL REFERENCES users(id),
    name             VARCHAR(256) NOT NULL,
    description      TEXT,
    market_type      VARCHAR(16)  NOT NULL CHECK (market_type IN ('crypto', 'stock', 'forex', 'futures')),
    symbols          JSONB        NOT NULL DEFAULT '[]',
    required_symbols VARCHAR(8)   NOT NULL DEFAULT 'single' CHECK (required_symbols IN ('single', 'multi')),
    config           JSONB        NOT NULL DEFAULT '{}',
    status           VARCHAR(16)  NOT NULL DEFAULT 'inactive' CHECK (status IN ('active', 'inactive', 'draft')),
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);
