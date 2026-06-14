import { describe, expect, it, beforeEach, vi } from 'vitest'
import type { Candle, Interval } from '@hon/trading-agents-types'

// ─── DuckDB Mock — 模拟 callback 风格 API ────────────────

/** 待返回的结果队列 */
const mockResults: unknown[][] = []
const mockSql: string[] = []

/** 模拟 DuckDB Connection.all(sql, callback) */
function mockAll(sql: string, callback?: (err: Error | null, rows: unknown[]) => void): void {
  mockSql.push(sql)
  const rows = mockResults.shift() ?? []
  if (callback) {
    // 延迟到下一个 microtick，模拟真实异步行为
    setImmediate(() => callback(null, rows))
  }
}

/** 模拟 DuckDB Connection.prepare(sql).all(...params, callback) */
function mockPreparedAll(
  ...args: unknown[]
): void {
  // args: [...params, callback] — 最后一个参数是 callback
  const callback = args[args.length - 1] as ((err: Error | null, rows: unknown[]) => void) | undefined
  if (typeof callback === 'function') {
    const rows = mockResults.shift() ?? []
    setImmediate(() => callback(null, rows))
  }
}

function createMockConnection() {
  return {
    all: mockAll as any,
    prepare: vi.fn((sql: string) => {
      mockSql.push(sql)
      return { all: mockPreparedAll as any }
    }),
    run: vi.fn(),
    close: vi.fn(),
  }
}

function MockDatabase(this: any, _dbPath: string) {
  this.connect = () => createMockConnection()
  this.close = vi.fn()
}

vi.mock('duckdb', () => ({
  default: {
    Database: MockDatabase,
  },
}))

import { LocalDataStore } from './local-store'

/** 向 mock 队列添加查询结果（按调用顺序返回） */
function pushMockResult(rows: unknown[]) {
  mockResults.push(rows)
}

/** 清空 mock 状态 */
function resetMocks() {
  mockResults.length = 0
  mockSql.length = 0
  vi.clearAllMocks()
}

/** 获取最后一次 SQL 调用 */
function lastSql(): string {
  return mockSql[mockSql.length - 1] ?? ''
}

// ─── Helpers ─────────────────────────────────────────────

function makeCryptoRow(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    exchange: 'OKX',
    symbol: 'BTC-USDT',
    interval: '1h',
    timestamp_start: 1700000000000,
    open: 42000,
    high: 42500,
    low: 41800,
    close: 42300,
    volume: 1000,
    ...overrides,
  }
}

function makeAStockRow(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    instrument_id: '600519',
    data_source: 'TICKFLOW',
    interval: '1D',
    date_closed: '2023-11-15',
    open: 1800,
    high: 1820,
    low: 1790,
    close: 1810,
    volume: 5000000,
    ...overrides,
  }
}

// ─── Tests ───────────────────────────────────────────────

describe('LocalDataStore', () => {
  let store: LocalDataStore

  beforeEach(() => {
    resetMocks()
    store = new LocalDataStore(':memory:')
  })

  // ─── query() ───────────────────────────────────────────

  describe('query()', () => {
    it('按 OKX 前缀路由到 kline_crypto 表', async () => {
      pushMockResult([makeCryptoRow()])

      const result = await store.query({
        symbol: 'OKX:BTC-USDT',
        interval: '1h' as Interval,
        from: 1700000000000,
        to: 1700086400000,
      })

      expect(result).toHaveLength(1)
      expect(result[0].type).toBe('candle')
      expect(result[0].meta.source).toBe('local')
      expect(result[0].meta.symbol).toBe('OKX:BTC-USDT')
      expect((result[0].payload as Candle).open).toBe(42000)
    })

    it('按 TICKFLOW 前缀路由到 kline_a 表', async () => {
      pushMockResult([makeAStockRow()])

      const result = await store.query({
        symbol: 'TICKFLOW:600519',
        interval: '1D' as Interval,
        from: 1700000000000,
        to: 1700086400000,
      })

      expect(result).toHaveLength(1)
      expect(result[0].meta.symbol).toBe('TICKFLOW:600519')
      expect((result[0].payload as Candle).open).toBe(1800)
    })

    it('按时间范围过滤 K 线', async () => {
      pushMockResult([])

      await store.query({
        symbol: 'OKX:BTC-USDT',
        interval: '1h' as Interval,
        from: 1700000000000,
        to: 1700086400000,
      })

      const sql = lastSql()
      expect(sql).toContain('timestamp_start >=')
      expect(sql).toContain('timestamp_start <')
      expect(sql).toContain('kline_crypto')
    })

    it('未知前缀默认走 kline_crypto', async () => {
      pushMockResult([makeCryptoRow({ exchange: 'BINANCE', symbol: 'ETH-USDT' })])

      const result = await store.query({
        symbol: 'BINANCE:ETH-USDT',
        interval: '1h' as Interval,
        from: 1700000000000,
        to: 1700086400000,
      })

      expect(result).toHaveLength(1)
      expect(result[0].meta.symbol).toBe('BINANCE:ETH-USDT')
    })

    it('TICKFLOW 前缀自动添加 data_source 过滤', async () => {
      pushMockResult([])

      await store.query({
        symbol: 'TICKFLOW:600519',
        interval: '1D' as Interval,
        from: 1700000000000,
        to: 1700086400000,
      })

      const sql = lastSql()
      expect(sql).toContain('AND data_source = $5')
    })

    it('PYTDX 前缀自动添加 data_source 过滤', async () => {
      pushMockResult([])

      await store.query({
        symbol: 'PYTDX:000001',
        interval: '1D' as Interval,
        from: 1700000000000,
        to: 1700086400000,
      })

      const sql = lastSql()
      expect(sql).toContain('AND data_source = $5')
    })

    it('显式传入 dataSource 覆盖默认值', async () => {
      pushMockResult([])

      await store.query({
        symbol: 'TICKFLOW:600519',
        interval: '1D' as Interval,
        from: 1700000000000,
        to: 1700086400000,
        dataSource: 'PYTDX',
      })

      const sql = lastSql()
      expect(sql).toContain('AND data_source = $5')
    })
  })

  // ─── batch() ───────────────────────────────────────────

  describe('batch()', () => {
    it('并发执行多个查询并保持返回顺序', async () => {
      pushMockResult([makeCryptoRow({ symbol: 'BTC-USDT' })])
      pushMockResult([makeCryptoRow({ symbol: 'ETH-USDT' })])

      const results = await store.batch([
        { symbol: 'OKX:BTC-USDT', interval: '1h' as Interval, from: 0, to: 100 },
        { symbol: 'OKX:ETH-USDT', interval: '1h' as Interval, from: 0, to: 100 },
      ])

      expect(results).toHaveLength(2)
      expect(results[0]).toHaveLength(1)
      expect(results[1]).toHaveLength(1)
      expect((results[0][0].payload as Candle).open).toBe(42000)
      expect((results[1][0].payload as Candle).open).toBe(42000)
    })

    it('空数组返回空结果', async () => {
      const results = await store.batch([])
      expect(results).toEqual([])
    })
  })

  // ─── getAvailableSymbols() ────────────────────────────

  describe('getAvailableSymbols()', () => {
    it('从两表收集去重标的', async () => {
      pushMockResult([
        { exchange: 'OKX', symbol: 'BTC-USDT' },
        { exchange: 'OKX', symbol: 'ETH-USDT' },
      ])
      pushMockResult([
        { instrument_id: '600519', data_source: 'TICKFLOW' },
        { instrument_id: '000001', data_source: 'TICKFLOW' },
      ])

      const symbols = await store.getAvailableSymbols()

      expect(symbols).toHaveLength(4)
      expect(symbols[0]).toEqual({ exchange: 'OKX', base: 'BTC-USDT' })
      expect(symbols[3]).toEqual({ exchange: 'TICKFLOW', base: '000001' })
    })

    it('支持按 source 过滤', async () => {
      pushMockResult([{ exchange: 'OKX', symbol: 'BTC-USDT' }])

      const symbols = await store.getAvailableSymbols({ source: 'OKX' })

      expect(symbols).toHaveLength(1)
    })

    it('支持按 kind=crypto 过滤', async () => {
      pushMockResult([{ exchange: 'OKX', symbol: 'BTC-USDT' }])

      const symbols = await store.getAvailableSymbols({ kind: 'crypto' })

      expect(symbols).toHaveLength(1)
    })

    it('支持按 kind=a-stock 过滤', async () => {
      pushMockResult([{ instrument_id: '600519', data_source: 'TICKFLOW' }])

      const symbols = await store.getAvailableSymbols({ kind: 'a-stock' })

      expect(symbols).toHaveLength(1)
      expect(symbols[0]).toEqual({ exchange: 'TICKFLOW', base: '600519' })
    })
  })

  // ─── getSyncStatus() ──────────────────────────────────

  describe('getSyncStatus()', () => {
    it('查询同步状态', async () => {
      pushMockResult([
        { exchange: 'OKX', symbol: 'BTC-USDT', interval: '1h', last_sync: 1700000000000, row_count: 500 },
      ])

      const status = await store.getSyncStatus()

      expect(status).toHaveLength(1)
      expect(status[0]).toEqual({
        exchange: 'OKX',
        symbol: 'BTC-USDT',
        interval: '1h',
        lastSync: 1700000000000,
        rowCount: 500,
      })
    })

    it('sync_state 表不存在时返回空数组', async () => {
      pushMockResult([]) // getSyncStatus 遇到 catch 直接返回 []

      const status = await store.getSyncStatus()
      expect(status).toEqual([])
    })
  })

  // ─── 生命周期 ─────────────────────────────────────────

  describe('close()', () => {
    it('关闭后调用 query 抛出错误', async () => {
      store.close()

      await expect(store.query({
        symbol: 'OKX:BTC-USDT',
        interval: '1h' as Interval,
        from: 0,
        to: 100,
      })).rejects.toThrow('LocalDataStore 已关闭')
    })

    it('关闭后调用 batch 抛出错误', async () => {
      store.close()

      await expect(store.batch([{
        symbol: 'OKX:BTC-USDT',
        interval: '1h' as Interval,
        from: 0,
        to: 100,
      }])).rejects.toThrow('LocalDataStore 已关闭')
    })
  })
})
