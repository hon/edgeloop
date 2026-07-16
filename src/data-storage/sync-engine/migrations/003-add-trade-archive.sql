-- 003-add-trade-archive.sql: 交易数据归档表
-- 须在 002-instruments.sql 之后执行（trade_fills / trade_orders / trade_position_snapshots
-- 的 instrument_id 外键引用 instruments(id)）。
-- 设计依据：ADR-005（本地交易数据归档）+ lesson-035（归档表 FK 引用统一真相源，不冗余 exchange）。
-- 幂等：所有 CREATE 使用 IF NOT EXISTS。

-- ============================================================
-- 1. trade_fills (成交明细表 — 高频增量同步)
-- ============================================================
CREATE TABLE IF NOT EXISTS trade_fills (
    id              BIGSERIAL PRIMARY KEY,
    order_id        TEXT NOT NULL,         -- OKX 订单 ID
    instrument_id   UUID NOT NULL REFERENCES instruments(id),  -- 标的（FK → instruments.id，统一真相源）
    trade_id        TEXT NOT NULL,         -- OKX 成交 ID（唯一）
    side            TEXT NOT NULL,         -- buy / sell
    pos_side        TEXT,                  -- long / short（方向）

    -- 成交详情
    fill_px         DECIMAL NOT NULL,      -- 成交价格
    fill_qty        DECIMAL NOT NULL,      -- 成交数量
    fill_time       TIMESTAMPTZ NOT NULL,  -- 成交时间

    -- 费用和盈亏
    fee             DECIMAL NOT NULL,      -- 手续费（逐笔）
    fee_ccy         TEXT NOT NULL,         -- 手续费币种
    pnl             DECIMAL,               -- 盈亏（平仓方向）

    -- 元数据
    synced_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),  -- 同步时间
    raw_json        JSONB,                 -- OKX 原始响应（完整保留）

    UNIQUE (instrument_id, trade_id)
);

-- 用于按订单聚合查询
CREATE INDEX IF NOT EXISTS idx_trade_fills_order_id ON trade_fills (order_id);
-- 用于按时间范围查询（复盘场景）
CREATE INDEX IF NOT EXISTS idx_trade_fills_time ON trade_fills (fill_time DESC);

-- ============================================================
-- 2. trade_orders (历史订单表 — 含全部状态，低频全量同步)
-- ============================================================
CREATE TABLE IF NOT EXISTS trade_orders (
    id              BIGSERIAL PRIMARY KEY,
    order_id        TEXT NOT NULL,         -- 平台订单 ID
    instrument_id   UUID NOT NULL REFERENCES instruments(id),  -- 标的（FK → instruments.id）
    side            TEXT NOT NULL,         -- buy / sell
    pos_side        TEXT,                  -- long / short（方向）
    order_type      TEXT NOT NULL,         -- market / limit / post_only / fok / ioc

    -- 数量和价格
    sz              DECIMAL NOT NULL,      -- 委托数量
    px              DECIMAL,               -- 委托价格（撤单限价单分析）
    fill_sz         DECIMAL NOT NULL,      -- 成交数量（快照值）
    avg_px          DECIMAL,               -- 成交均价

    -- 状态和时间
    state           TEXT NOT NULL,         -- filled / canceled / live / partially_filled
    category        TEXT,                  -- 订单类别：normal / full_liquidation / partial_liquidation（撤单原因）
    c_time          TIMESTAMPTZ NOT NULL,  -- 创建时间
    u_time          TIMESTAMPTZ,           -- 更新时间

    -- 费用和盈亏
    pnl             DECIMAL,
    fill_fee        DECIMAL,
    fill_fee_ccy    TEXT,

    -- 杠杆和衍生信息
    lever           INTEGER,               -- 杠杆倍数

    -- 元数据
    synced_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    raw_json        JSONB,                 -- 保留平台原始响应（跨平台差异字段放这里）

    UNIQUE (instrument_id, order_id)
);

CREATE INDEX IF NOT EXISTS idx_trade_orders_time ON trade_orders (c_time DESC);
CREATE INDEX IF NOT EXISTS idx_trade_orders_instrument_id ON trade_orders (instrument_id);
CREATE INDEX IF NOT EXISTS idx_trade_orders_state ON trade_orders (state);

-- ============================================================
-- 3. trade_position_snapshots (持仓快照表 — 可选，后续扩展)
-- ============================================================
CREATE TABLE IF NOT EXISTS trade_position_snapshots (
    id              BIGSERIAL PRIMARY KEY,
    instrument_id   UUID NOT NULL REFERENCES instruments(id),  -- 标的（FK → instruments.id）
    pos_side        TEXT NOT NULL,
    qty             DECIMAL NOT NULL,
    avg_px          DECIMAL,
    unrealized_pnl  DECIMAL,
    snapshot_at     TIMESTAMPTZ NOT NULL,
    synced_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_position_snapshots_time ON trade_position_snapshots (snapshot_at DESC);
