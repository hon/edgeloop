/**
 * DuckDB 表结构定义 — 唯一权威来源。
 *
 * {@link DuckDBWriter} 从此文件引用建表语句和行类型，
 * {@link LocalDataStore} 从此文件引用字段名常量和类型。
 * 新增表时只需修改这一个文件。
 *
 * @see {@link ../../../../../openspec/specs/global/data-pipeline-restructure.md | 数据管道重构设计}
 */

/** kline_crypto 表全部字段名（snake_case，与建表 SQL 一致） */
export const CRYPTO_COLUMNS = [
  'exchange',
  'symbol',
  'interval',
  'timestamp_start',
  'open',
  'high',
  'low',
  'close',
  'volume',
  'quote_volume',
  'trades_count',
  'taker_buy_volume',
  'taker_buy_quote',
  'open_interest',
  'is_complete',
  'fetched_at',
]

/** kline_a 表全部字段名（snake_case，与建表 SQL 一致） */
export const A_STOCK_COLUMNS = [
  'instrument_id',
  'data_source',
  'interval',
  'date_closed',
  'open',
  'high',
  'low',
  'close',
  'volume',
  'amount',
  'adjust_flag',
  'change_ratio',
  'turnover_rate',
  'trade_days',
  'fetched_at',
]

/** exchanges 表全部字段名（snake_case，与建表 SQL 一致） */
export const EXCHANGES_COLUMNS = [
  'exchange_id',
  'name',
  'market_type',
  'status',
  'timezone',
  'maker_fee',
  'taker_fee',
  'metadata',
  'created_at',
]

/** market_sessions 表全部字段名（snake_case，与建表 SQL 一致） */
export const MARKET_SESSIONS_COLUMNS = [
  'session_id',
  'exchange_id',
  'session_type',
  'open_time',
  'close_time',
  'days_mask',
]

/** market_calendar 表全部字段名（snake_case，与建表 SQL 一致） */
export const MARKET_CALENDAR_COLUMNS = [
  'id',
  'market_type',
  'date',
  'is_open',
  'note',
]

/** strategies 表全部字段名（snake_case，与建表 SQL 一致） */
export const STRATEGIES_COLUMNS = [
  'strategy_id',
  'user_id',
  'name',
  'description',
  'market_type',
  'symbols',
  'required_symbols',
  'config',
  'status',
  'created_at',
  'updated_at',
]

/** instruments 表全部字段名（snake_case，与建表 SQL 一致） */
export const INSTRUMENTS_COLUMNS = [
  'id',
  'exchange',
  'symbol',
  'market_type',
  'instrument_type',
  'name',
  'status',
  'metadata',
  'created_at',
]

/** 建表 SQL（十二张表） */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS kline_crypto (
    exchange         VARCHAR NOT NULL,
    symbol           VARCHAR NOT NULL,
    "interval"       VARCHAR NOT NULL,
    timestamp_start  BIGINT  NOT NULL,
    open             DOUBLE  NOT NULL,
    high             DOUBLE  NOT NULL,
    low              DOUBLE  NOT NULL,
    close            DOUBLE  NOT NULL,
    volume           DOUBLE  NOT NULL,
    quote_volume     DOUBLE  DEFAULT 0,
    trades_count     BIGINT  DEFAULT 0,
    taker_buy_volume DOUBLE  DEFAULT 0,
    taker_buy_quote  DOUBLE  DEFAULT 0,
    open_interest    DOUBLE  DEFAULT 0,
    is_complete      BOOLEAN DEFAULT TRUE,
    fetched_at       TIMESTAMP DEFAULT now(),
    UNIQUE (exchange, symbol, "interval", timestamp_start)
);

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
    fetched_at      TIMESTAMP       DEFAULT now(),
    UNIQUE (instrument_id, "interval", date_closed, adjust_flag, data_source)
);

CREATE TABLE IF NOT EXISTS adjust_factor_a (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'TICKFLOW',
    date            DATE            NOT NULL,
    adj_factor      DECIMAL(20,8)   NOT NULL,
    UNIQUE (instrument_id, date, data_source)
);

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

CREATE TABLE IF NOT EXISTS pytdx_xdxr (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'PYTDX',
    ex_date         DATE            NOT NULL,
    category        VARCHAR,
    fenghong_before DECIMAL(10,4),
    fenghong_after  DECIMAL(10,4),
    UNIQUE (instrument_id, ex_date, category)
);

CREATE TABLE IF NOT EXISTS pytdx_category (
    instrument_id   VARCHAR         NOT NULL,
    data_source     VARCHAR         NOT NULL DEFAULT 'PYTDX',
    category_name   VARCHAR         NOT NULL,
    category_type   VARCHAR         NOT NULL DEFAULT 'industry',
    UNIQUE (instrument_id, category_name, category_type)
);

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

CREATE TABLE IF NOT EXISTS market_calendar (
    id           SERIAL      NOT NULL PRIMARY KEY,
    market_type  VARCHAR(16) NOT NULL,
    date         DATE        NOT NULL,
    is_open      BOOLEAN     NOT NULL,
    note         TEXT,
    UNIQUE (market_type, date)
);

CREATE TABLE IF NOT EXISTS strategies (
    strategy_id      VARCHAR(128) NOT NULL PRIMARY KEY,
    user_id          UUID NOT NULL REFERENCES users(id),
    name             VARCHAR(256) NOT NULL,
    description      TEXT,
    market_type      VARCHAR(16) NOT NULL CHECK (market_type IN ('crypto', 'stock', 'forex', 'futures')),
    symbols          JSONB NOT NULL DEFAULT '[]',
    required_symbols VARCHAR(8) NOT NULL DEFAULT 'single' CHECK (required_symbols IN ('single', 'multi')),
    config           JSONB NOT NULL DEFAULT '{}',
    status           VARCHAR(16) NOT NULL DEFAULT 'inactive' CHECK (status IN ('active', 'inactive', 'draft')),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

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
`

/**
 * 期望的表结构定义。
 * 由 {@link parseExpectedSchema} 从 {@link SCHEMA_SQL} 解析得到。
 */
export interface ExpectedTableDef {
  /** 期望的列名集合 */
  columns: Set<string>
  /** 期望的唯一约束列表（含 CREATE UNIQUE INDEX SQL） */
  uniqueConstraints: { name: string; sql: string }[]
}

/**
 * 从 SCHEMA_SQL 解析期望的表结构。
 *
 * 遍历 `CREATE TABLE IF NOT EXISTS` 语句，提取每张表的列名集合和 UNIQUE 约束。
 * PRIMARY KEY 约束被跳过（用唯一索引替代）。
 *
 * @param schemaSql - 建表 SQL（如 {@link SCHEMA_SQL}）
 * @returns 表名到期望结构的映射
 */
export function parseExpectedSchema(schemaSql: string): Map<string, ExpectedTableDef> {
  const tables = new Map<string, ExpectedTableDef>()
  const tableRegex = /CREATE TABLE IF NOT EXISTS (\w+)\s*\(([\s\S]*?)\);/g
  let match: RegExpExecArray | null

  while ((match = tableRegex.exec(schemaSql)) !== null) {
    const name = match[1]
    const body = match[2]
    const columns = new Set<string>()
    const constraints: { name: string; sql: string }[] = []

    const lines = body.split('\n').map(l => l.trim()).filter(l => l.length > 0)

    for (const line of lines) {
      const trimmed = line.replace(/,$/, '').trim()
      if (/^UNIQUE\s*\(/.test(trimmed)) {
        const idxName = `uk_${name}`
        constraints.push({
          name: idxName,
          sql: `CREATE UNIQUE INDEX IF NOT EXISTS ${idxName} ON ${name}${trimmed.replace(/^UNIQUE/, '')}`,
        })
      } else if (/^PRIMARY\s+KEY\s*\(/.test(trimmed)) {
        // 跳过 PRIMARY KEY（用唯一索引替代）
        continue
      } else {
        const colMatch = trimmed.match(/^"?(\w+)"?\s/)
        if (colMatch) columns.add(colMatch[1])
      }
    }

    tables.set(name, { columns, uniqueConstraints: constraints })
  }

  return tables
}

/**
 * 加密货币 K 线数据行结构。
 *
 * 对应 `kline_crypto` 表的一行，包含交易所、交易对、周期和 OHLCV 等字段。
 */
export interface CryptoKlineRow {
  /** 交易所标识 */
  exchange: string
  /** 交易对 */
  symbol: string
  /** K 线周期 */
  interval: string
  /** K 线起始时间戳（Unix 毫秒） */
  timestampStart: number
  /** 开盘价 */
  open: number
  /** 最高价 */
  high: number
  /** 最低价 */
  low: number
  /** 收盘价 */
  close: number
  /** 成交量 */
  volume: number
  /** quote 成交量 */
  quoteVolume: number
  /** 成交笔数 */
  tradesCount: number
  /** Taker 主动买入量 */
  takerBuyVolume: number
  /** Taker 主动买入额 */
  takerBuyQuote: number
  /** 持仓量 */
  openInterest: number
  /** K 线是否完整（已结束） */
  isComplete: boolean
}

/**
 * A 股 K 线数据行结构。
 *
 * 对应 `kline_a` 表的一行。
 */
export interface AKlineRow {
  /** 证券代码 */
  instrumentId: string
  /** 数据来源标识（TICKFLOW / PYTDX 等） */
  dataSource: string
  /** K 线周期 */
  interval: string
  /** 交易日（YYYY-MM-DD） */
  dateClosed: string
  /** 开盘价 */
  open: number
  /** 最高价 */
  high: number
  /** 最低价 */
  low: number
  /** 收盘价 */
  close: number
  /** 成交量 */
  volume: number
  /** 成交额（元） */
  amount: number
  /** 复权标记 */
  adjustFlag: string
  /** 涨跌幅 */
  changeRatio: number | null
  /** 换手率 */
  turnoverRate: number | null
  /** 交易天数 */
  tradeDays: number | null
}

/**
 * 策略元数据行结构。
 *
 * 对应 `strategies` 表的一行，包含策略标识、名称、描述、市场类型、标的、配置等字段。
 */
export interface StrategyRow {
  /** 策略业务标识，对应 Strategy.id */
  strategyId: string
  /** 所属用户 ID */
  userId: string
  /** 策略名称 */
  name: string
  /** 策略描述 */
  description: string | null
  /** 市场类型 */
  marketType: string
  /** 关联标的数组 */
  symbols: string[]
  /** 必要标的数量约束（single / multi） */
  requiredSymbols: string
  /** 策略配置参数 */
  config: Record<string, unknown>
  /** 策略状态 */
  status: string
  /** 创建时间 */
  createdAt: string
  /** 更新时间 */
  updatedAt: string
}

/**
 * 标的元数据行结构。
 *
 * 对应 `instruments` 表的一行，作为所有交易标的的统一元数据真相源。
 */
export interface InstrumentsRow {
  /** UUID（可选，写入时由数据库自动生成） */
  id?: string
  /** 交易所标识 */
  exchange: string
  /** 标的代码/交易对 */
  symbol: string
  /** 市场类型（crypto / a-stock） */
  marketType: string
  /** 合约类型（spot / perpetual / future / option） */
  instrumentType: string
  /** 可读名称（如"贵州茅台"），可选 */
  name: string | null
  /** 状态（active / inactive / delisted） */
  status: string
  /** 扩展元数据 */
  metadata: Record<string, unknown>
  /** 创建时间 */
  createdAt: string
}
