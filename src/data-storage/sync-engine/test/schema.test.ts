import { describe, expect, it } from 'vitest'
import { SCHEMA_SQL, CRYPTO_COLUMNS, A_STOCK_COLUMNS, EXCHANGES_COLUMNS, MARKET_SESSIONS_COLUMNS, MARKET_CALENDAR_COLUMNS, STRATEGIES_COLUMNS, INSTRUMENTS_COLUMNS, parseExpectedSchema, type ExpectedTableDef, type CryptoKlineRow, type AKlineRow, type StrategyRow, type InstrumentsRow } from '../src/sink/schema'

describe('Schema 集中管理', () => {
  describe('SCHEMA_SQL', () => {
    it('包含 kline_crypto 建表语句', () => {
      expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS kline_crypto')
    })

    it('包含 kline_a 建表语句', () => {
      expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS kline_a')
    })

    it('包含 adjust_factor_a 建表语句', () => {
      expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS adjust_factor_a')
    })

    it('包含 stock_info 建表语句', () => {
      expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS stock_info')
    })

    it('包含 Layer 2 pytdx_financial 建表语句', () => {
      expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS pytdx_financial')
    })

    it('包含 Layer 2 pytdx_xdxr 建表语句', () => {
      expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS pytdx_xdxr')
    })

    it('包含 Layer 2 pytdx_category 建表语句', () => {
      expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS pytdx_category')
    })

    it('包含 exchanges 建表语句', () => {
      expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS exchanges')
    })

    it('包含 market_sessions 建表语句', () => {
      expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS market_sessions')
    })

    it('包含 market_calendar 建表语句', () => {
      expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS market_calendar')
    })

    it('包含 strategies 建表语句', () => {
      expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS strategies')
    })

    it('包含 instruments 建表语句', () => {
      expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS instruments')
    })

    it('kline_a UNIQUE 约束包含 data_source', () => {
      expect(SCHEMA_SQL).toContain('UNIQUE (instrument_id, "interval", date_closed, adjust_flag, data_source)')
    })
  })

  describe('CRYPTO_COLUMNS', () => {
    it('包含 kline_crypto 全部字段名', () => {
      expect(CRYPTO_COLUMNS).toContain('exchange')
      expect(CRYPTO_COLUMNS).toContain('symbol')
      expect(CRYPTO_COLUMNS).toContain('interval')
      expect(CRYPTO_COLUMNS).toContain('timestamp_start')
      expect(CRYPTO_COLUMNS).toContain('open')
      expect(CRYPTO_COLUMNS).toContain('high')
      expect(CRYPTO_COLUMNS).toContain('low')
      expect(CRYPTO_COLUMNS).toContain('close')
      expect(CRYPTO_COLUMNS).toContain('volume')
      expect(CRYPTO_COLUMNS).toContain('quote_volume')
      expect(CRYPTO_COLUMNS).toContain('trades_count')
      expect(CRYPTO_COLUMNS).toContain('taker_buy_volume')
      expect(CRYPTO_COLUMNS).toContain('taker_buy_quote')
      expect(CRYPTO_COLUMNS).toContain('open_interest')
      expect(CRYPTO_COLUMNS).toContain('is_complete')
    })

    it('字段名与建表语句列名一致', () => {
      for (const col of CRYPTO_COLUMNS) {
        // 每个字段名应在 kline_crypto 建表语句中出现
        expect(SCHEMA_SQL).toContain(col)
      }
    })
  })

  describe('A_STOCK_COLUMNS', () => {
    it('包含 kline_a 全部字段名', () => {
      expect(A_STOCK_COLUMNS).toContain('instrument_id')
      expect(A_STOCK_COLUMNS).toContain('data_source')
      expect(A_STOCK_COLUMNS).toContain('interval')
      expect(A_STOCK_COLUMNS).toContain('date_closed')
      expect(A_STOCK_COLUMNS).toContain('open')
      expect(A_STOCK_COLUMNS).toContain('high')
      expect(A_STOCK_COLUMNS).toContain('low')
      expect(A_STOCK_COLUMNS).toContain('close')
      expect(A_STOCK_COLUMNS).toContain('volume')
      expect(A_STOCK_COLUMNS).toContain('amount')
      expect(A_STOCK_COLUMNS).toContain('adjust_flag')
      expect(A_STOCK_COLUMNS).toContain('change_ratio')
      expect(A_STOCK_COLUMNS).toContain('turnover_rate')
      expect(A_STOCK_COLUMNS).toContain('trade_days')
    })

    it('字段名与建表语句列名一致', () => {
      for (const col of A_STOCK_COLUMNS) {
        expect(SCHEMA_SQL).toContain(col)
      }
    })
  })

  describe('parseExpectedSchema', () => {
    it('解析 SCHEMA_SQL 返回 12 张表', () => {
      const tables = parseExpectedSchema(SCHEMA_SQL)
      expect(tables.size).toBe(12)
    })

    it('kline_a 列集合包含 data_source', () => {
      const tables = parseExpectedSchema(SCHEMA_SQL)
      const cols = tables.get('kline_a')?.columns
      expect(cols?.has('data_source')).toBe(true)
      expect(cols?.has('instrument_id')).toBe(true)
      expect(cols?.has('interval')).toBe(true)
      expect(cols?.size).toBe(15)
    })

    it('kline_crypto 列集合不包含 data_source', () => {
      const tables = parseExpectedSchema(SCHEMA_SQL)
      const cols = tables.get('kline_crypto')?.columns
      expect(cols?.has('data_source')).toBe(false)
      expect(cols?.has('close')).toBe(true)
    })

    it('kline_a 的 UNIQUE 约束包含 data_source', () => {
      const tables = parseExpectedSchema(SCHEMA_SQL)
      const constraints = tables.get('kline_a')?.uniqueConstraints ?? []
      expect(constraints.length).toBeGreaterThan(0)
      const hasDataSourceConstraint = constraints.some(c =>
        c.sql.includes('data_source'),
      )
      expect(hasDataSourceConstraint).toBe(true)
    })

    it('adjust_factor_a 的 UNIQUE 约束包含 data_source', () => {
      const tables = parseExpectedSchema(SCHEMA_SQL)
      const constraints = tables.get('adjust_factor_a')?.uniqueConstraints ?? []
      expect(constraints.length).toBeGreaterThan(0)
      const hasDataSourceConstraint = constraints.some(c =>
        c.sql.includes('data_source'),
      )
      expect(hasDataSourceConstraint).toBe(true)
    })

    it('stock_info 的 columns 包含 data_source', () => {
      const tables = parseExpectedSchema(SCHEMA_SQL)
      const cols = tables.get('stock_info')?.columns
      expect(cols?.has('data_source')).toBe(true)
    })

    it('解析 exchanges 列集合', () => {
      const tables = parseExpectedSchema(SCHEMA_SQL)
      const cols = tables.get('exchanges')?.columns
      expect(cols?.has('exchange_id')).toBe(true)
      expect(cols?.has('market_type')).toBe(true)
      expect(cols?.has('name')).toBe(true)
      expect(cols?.has('timezone')).toBe(true)
      expect(cols?.size).toBe(9)
    })

    it('解析 market_sessions 列集合和 UNIQUE 约束', () => {
      const tables = parseExpectedSchema(SCHEMA_SQL)
      const cols = tables.get('market_sessions')?.columns
      expect(cols?.has('exchange_id')).toBe(true)
      expect(cols?.has('session_type')).toBe(true)
      const constraints = tables.get('market_sessions')?.uniqueConstraints ?? []
      expect(constraints.length).toBeGreaterThan(0)
      expect(constraints.some(c => c.sql.includes('exchange_id, session_type'))).toBe(true)
    })

    it('解析 market_calendar 列集合和 UNIQUE 约束', () => {
      const tables = parseExpectedSchema(SCHEMA_SQL)
      const cols = tables.get('market_calendar')?.columns
      expect(cols?.has('market_type')).toBe(true)
      expect(cols?.has('date')).toBe(true)
      const constraints = tables.get('market_calendar')?.uniqueConstraints ?? []
      expect(constraints.some(c => c.sql.includes('market_type, date'))).toBe(true)
    })

    it('解析 strategies 列集合和 PRIMARY KEY', () => {
      const tables = parseExpectedSchema(SCHEMA_SQL)
      const cols = tables.get('strategies')?.columns
      expect(cols?.has('strategy_id')).toBe(true)
      expect(cols?.has('user_id')).toBe(true)
      expect(cols?.has('name')).toBe(true)
      expect(cols?.has('market_type')).toBe(true)
      expect(cols?.has('symbols')).toBe(true)
      expect(cols?.has('required_symbols')).toBe(true)
      expect(cols?.has('config')).toBe(true)
      expect(cols?.has('status')).toBe(true)
      expect(cols?.has('created_at')).toBe(true)
      expect(cols?.has('updated_at')).toBe(true)
      expect(cols?.size).toBe(11)
    })
  })

  describe('EXCHANGES_COLUMNS', () => {
    it('包含 exchanges 全部字段名', () => {
      expect(EXCHANGES_COLUMNS).toContain('exchange_id')
      expect(EXCHANGES_COLUMNS).toContain('name')
      expect(EXCHANGES_COLUMNS).toContain('market_type')
      expect(EXCHANGES_COLUMNS).toContain('status')
      expect(EXCHANGES_COLUMNS).toContain('timezone')
      expect(EXCHANGES_COLUMNS).toContain('maker_fee')
      expect(EXCHANGES_COLUMNS).toContain('taker_fee')
      expect(EXCHANGES_COLUMNS).toContain('metadata')
      expect(EXCHANGES_COLUMNS).toContain('created_at')
    })

    it('字段名与建表语句列名一致', () => {
      for (const col of EXCHANGES_COLUMNS) {
        expect(SCHEMA_SQL).toContain(col)
      }
    })
  })

  describe('MARKET_SESSIONS_COLUMNS', () => {
    it('包含 market_sessions 全部字段名', () => {
      expect(MARKET_SESSIONS_COLUMNS).toContain('session_id')
      expect(MARKET_SESSIONS_COLUMNS).toContain('exchange_id')
      expect(MARKET_SESSIONS_COLUMNS).toContain('session_type')
      expect(MARKET_SESSIONS_COLUMNS).toContain('open_time')
      expect(MARKET_SESSIONS_COLUMNS).toContain('close_time')
      expect(MARKET_SESSIONS_COLUMNS).toContain('days_mask')
    })

    it('字段名与建表语句列名一致', () => {
      for (const col of MARKET_SESSIONS_COLUMNS) {
        expect(SCHEMA_SQL).toContain(col)
      }
    })
  })

  describe('MARKET_CALENDAR_COLUMNS', () => {
    it('包含 market_calendar 全部字段名', () => {
      expect(MARKET_CALENDAR_COLUMNS).toContain('id')
      expect(MARKET_CALENDAR_COLUMNS).toContain('market_type')
      expect(MARKET_CALENDAR_COLUMNS).toContain('date')
      expect(MARKET_CALENDAR_COLUMNS).toContain('is_open')
      expect(MARKET_CALENDAR_COLUMNS).toContain('note')
    })

    it('字段名与建表语句列名一致', () => {
      for (const col of MARKET_CALENDAR_COLUMNS) {
        expect(SCHEMA_SQL).toContain(col)
      }
    })
  })

  describe('STRATEGIES_COLUMNS', () => {
    it('包含 strategies 全部字段名', () => {
      expect(STRATEGIES_COLUMNS).toContain('strategy_id')
      expect(STRATEGIES_COLUMNS).toContain('user_id')
      expect(STRATEGIES_COLUMNS).toContain('name')
      expect(STRATEGIES_COLUMNS).toContain('description')
      expect(STRATEGIES_COLUMNS).toContain('market_type')
      expect(STRATEGIES_COLUMNS).toContain('symbols')
      expect(STRATEGIES_COLUMNS).toContain('required_symbols')
      expect(STRATEGIES_COLUMNS).toContain('config')
      expect(STRATEGIES_COLUMNS).toContain('status')
      expect(STRATEGIES_COLUMNS).toContain('created_at')
      expect(STRATEGIES_COLUMNS).toContain('updated_at')
    })

    it('字段名与建表语句列名一致', () => {
      for (const col of STRATEGIES_COLUMNS) {
        expect(SCHEMA_SQL).toContain(col)
      }
    })
  })

  describe('INSTRUMENTS_COLUMNS', () => {
    it('包含 instruments 全部字段名', () => {
      expect(INSTRUMENTS_COLUMNS).toContain('id')
      expect(INSTRUMENTS_COLUMNS).toContain('exchange')
      expect(INSTRUMENTS_COLUMNS).toContain('symbol')
      expect(INSTRUMENTS_COLUMNS).toContain('market_type')
      expect(INSTRUMENTS_COLUMNS).toContain('instrument_type')
      expect(INSTRUMENTS_COLUMNS).toContain('name')
      expect(INSTRUMENTS_COLUMNS).toContain('status')
      expect(INSTRUMENTS_COLUMNS).toContain('metadata')
      expect(INSTRUMENTS_COLUMNS).toContain('created_at')
    })

    it('字段名与建表语句列名一致', () => {
      for (const col of INSTRUMENTS_COLUMNS) {
        expect(SCHEMA_SQL).toContain(col)
      }
    })
  })

  describe('InstrumentsRow 类型', () => {
    it('类型可被引用', () => {
      const row: InstrumentsRow = {
        exchange: 'OKX',
        symbol: 'BTC/USDT',
        marketType: 'crypto',
        instrumentType: 'spot',
        name: null,
        status: 'active',
        metadata: {},
        createdAt: '2026-07-07T00:00:00Z',
      }
      expect(row.exchange).toBe('OKX')
      expect(row.instrumentType).toBe('spot')
    })
  })

  describe('CryptoKlineRow 与 AKlineRow 类型', () => {
    it('CryptoKlineRow 类型可被引用', () => {
      // 类型检查 — 编译时验证
      const row: CryptoKlineRow = {
        exchange: 'OKX',
        symbol: 'BTC-USDT',
        interval: '1h',
        timestampStart: 1700000000000,
        open: 42000,
        high: 42500,
        low: 41800,
        close: 42300,
        volume: 1000,
        quoteVolume: 50000,
        tradesCount: 100,
        takerBuyVolume: 600,
        takerBuyQuote: 30000,
        openInterest: 10000,
        isComplete: true,
      }
      expect(row.exchange).toBe('OKX')
    })

    it('AKlineRow 类型可被引用', () => {
      const row: AKlineRow = {
        instrumentId: '600519',
        dataSource: 'TICKFLOW',
        interval: '1D',
        dateClosed: '2023-11-15',
        open: 1800,
        high: 1820,
        low: 1790,
        close: 1810,
        volume: 5000000,
        amount: 9000000,
        adjustFlag: 'none',
        changeRatio: null,
        turnoverRate: null,
        tradeDays: null,
      }
      expect(row.instrumentId).toBe('600519')
      expect(row.dataSource).toBe('TICKFLOW')
    })

    it('StrategyRow 类型可被引用', () => {
      const row: StrategyRow = {
        strategyId: 'bollinger-reversal',
        name: '布林带反转策略',
        description: '基于布林带上下轨的超卖超买反转策略',
        marketType: 'crypto',
        symbols: ['BTC-USDT', 'ETH-USDT'],
        requiredSymbols: 'multi',
        config: { period: 20, stdDev: 2 },
        status: 'active',
        createdAt: '2026-07-05T00:00:00Z',
        updatedAt: '2026-07-05T00:00:00Z',
      }
      expect(row.strategyId).toBe('bollinger-reversal')
      expect(row.name).toBe('布林带反转策略')
      expect(row.requiredSymbols).toBe('multi')
    })
  })
})
