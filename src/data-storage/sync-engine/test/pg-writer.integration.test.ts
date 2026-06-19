/**
 * PgWriter 集成测试
 *
 * 使用独立测试数据库 + 真实 PostgreSQL。
 * 验证批量写入 + ON CONFLICT DO NOTHING 幂等性。
 *
 * @see {@link ../../openspec/specs/global/postgresql-timescaledb-migration.md#71-测试隔离 | 迁移设计 §7.1}
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import postgres from 'postgres'
import { PgWriter } from '../src/sink/pg-writer'
import type { CryptoKlineRow, AKlineRow } from '../src/sink/schema'

const ADMIN_URL = 'postgres://ta:ta_dev@localhost:5433/trading_agents'
const TEST_DB = `trading_agents_test_writer_${Date.now()}_${process.pid}`
const TEST_DB_URL = `postgres://ta:ta_dev@localhost:5433/${TEST_DB}`

let writer: PgWriter
let sql: postgres.Sql

beforeAll(async () => {
  const adminSql = postgres(ADMIN_URL)
  await adminSql.unsafe(`CREATE DATABASE ${TEST_DB}`)
  await adminSql.end()

  writer = new PgWriter(TEST_DB_URL)
  await writer.initialize()
  sql = postgres(TEST_DB_URL)
}, 30000)

afterAll(async () => {
  await writer.close()
  await sql.end()
  const adminSql = postgres(ADMIN_URL)
  await adminSql.unsafe(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE)`)
  await adminSql.end()
}, 15000)

beforeEach(async () => {
  await sql.unsafe('DELETE FROM kline_crypto')
  await sql.unsafe('DELETE FROM kline_a')
}, 5000)

describe('PgWriter', () => {
  const makeCryptoRow = (overrides: Partial<CryptoKlineRow> = {}): CryptoKlineRow => ({
    exchange: 'OKX',
    symbol: 'BTC/USDT',
    interval: '1h',
    timestampStart: 1700000000000,
    open: 44000,
    high: 44100,
    low: 43900,
    close: 44050,
    volume: 100,
    quoteVolume: 4405000,
    tradesCount: 500,
    takerBuyVolume: 60,
    takerBuyQuote: 2643000,
    openInterest: 1000000,
    isComplete: true,
    ...overrides,
  })

  describe('insertCrypto', () => {
    it('批量写入并验证数据', async () => {
      await writer.insertCrypto([makeCryptoRow()])
      const rows = await sql`SELECT count(*)::int as cnt FROM kline_crypto`
      expect(rows[0].cnt).toBe(1)
    })

    it('ON CONFLICT DO NOTHING 保证幂等', async () => {
      const row = makeCryptoRow()
      await writer.insertCrypto([row])
      await writer.insertCrypto([row]) // 重复写入
      const rows = await sql`SELECT count(*)::int as cnt FROM kline_crypto`
      expect(rows[0].cnt).toBe(1) // 仍然只有 1 行
    })

    it('空数组不执行任何操作', async () => {
      await writer.insertCrypto([])
      const rows = await sql`SELECT count(*)::int as cnt FROM kline_crypto`
      expect(rows[0].cnt).toBe(0)
    })

    it('写入不同 symbol 的数据', async () => {
      await writer.insertCrypto([
        makeCryptoRow({ symbol: 'BTC/USDT' }),
        makeCryptoRow({ symbol: 'ETH/USDT' }),
      ])
      const rows = await sql`SELECT symbol, count(*)::int as cnt FROM kline_crypto GROUP BY symbol ORDER BY symbol`
      expect(rows).toHaveLength(2)
      expect(rows[0].symbol).toBe('BTC/USDT')
      expect(rows[1].symbol).toBe('ETH/USDT')
    })
  })

  describe('insertAStock', () => {
    const makeAStockRow = (): AKlineRow => ({
      instrumentId: '600519',
      dataSource: 'TICKFLOW',
      interval: '1D',
      dateClosed: '2024-01-15',
      open: 1800,
      high: 1820,
      low: 1790,
      close: 1815,
      volume: 5000000,
      amount: 9000000000,
      adjustFlag: 'none',
      changeRatio: 0.83,
      turnoverRate: 1.2,
      tradeDays: 1,
    })

    it('写入并验证 A 股 K 线', async () => {
      await writer.insertAStock([makeAStockRow()])
      const rows = await sql`SELECT count(*)::int as cnt FROM kline_a`
      expect(rows[0].cnt).toBe(1)
    })
  })

  describe('close', () => {
    it('关闭后释放连接', async () => {
      const w = new PgWriter(TEST_DB_URL)
      await w.close()
      // close 后不可再操作（postgres.js 内部会处理）
    })
  })
})
