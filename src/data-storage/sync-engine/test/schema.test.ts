import { describe, expect, it } from 'vitest'
import { SCHEMA_SQL, CRYPTO_COLUMNS, A_STOCK_COLUMNS, parseExpectedSchema, type ExpectedTableDef, type CryptoKlineRow, type AKlineRow } from '../src/sink/schema'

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

    it('kline_a UNIQUE 约束包含 data_source', () => {
      expect(SCHEMA_SQL).toContain('UNIQUE (instrument_id, "interval", timestamp_start, adjust_flag, data_source)')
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
      expect(A_STOCK_COLUMNS).toContain('timestamp_start')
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
    it('解析 SCHEMA_SQL 返回 7 张表', () => {
      const tables = parseExpectedSchema(SCHEMA_SQL)
      expect(tables.size).toBe(7)
    })

    it('kline_a 列集合包含 data_source', () => {
      const tables = parseExpectedSchema(SCHEMA_SQL)
      const cols = tables.get('kline_a')?.columns
      expect(cols?.has('data_source')).toBe(true)
      expect(cols?.has('instrument_id')).toBe(true)
      expect(cols?.has('interval')).toBe(true)
      expect(cols?.has('timestamp_start')).toBe(true)
      expect(cols?.size).toBe(16)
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
        timestampStart: 1700000000000,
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
  })
})
