import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DuckDBWriter, type CryptoKlineRow } from '../src/sink/db-writer'

describe('DuckDBWriter', () => {
  let tmpDir: string
  let dbPath: string
  let writer: DuckDBWriter

  beforeEach(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'duckdb-'))
    dbPath = join(tmpDir, 'test.db')
    writer = new DuckDBWriter(dbPath)
    await writer.initialize()
  })

  afterEach(() => {
    writer.close()
    rmSync(tmpDir, { recursive: true, force: true })
  })

  it('创建表后 kline_crypto 存在', async () => {
    const tables = await writer.query<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`
    )
    const names = tables.map(t => t.name)
    expect(names).toContain('kline_crypto')
    expect(names).toContain('kline_a')
  })

  it('插入 kline_crypto 数据后可以查询', async () => {
    const rows: CryptoKlineRow[] = [{
      exchange: 'OKX',
      symbol: 'BTC-USDT-SWAP',
      interval: '1h',
      timestampStart: 1700000000000,
      open: 50000, high: 51000, low: 49000, close: 50500,
      volume: 1000, quoteVolume: 50000000,
      tradesCount: 5000, takerBuyVolume: 600, takerBuyQuote: 30000000,
      openInterest: 500000, isComplete: true,
    }]
    await writer.insertCrypto(rows)

    const result = await writer.query<Record<string, unknown>>(
      `SELECT * FROM kline_crypto WHERE symbol = 'BTC-USDT-SWAP'`
    )
    expect(result).toHaveLength(1)
    expect((result[0] as any).close).toBe(50500)
  })

  it('重复插入相同主键不报错（INSERT OR IGNORE）', async () => {
    const row: CryptoKlineRow = {
      exchange: 'OKX', symbol: 'ETH-USDT', interval: '1h',
      timestampStart: 1700000000000,
      open: 3000, high: 3100, low: 2900, close: 3050,
      volume: 500, quoteVolume: 1500000,
      tradesCount: 2000, takerBuyVolume: 300, takerBuyQuote: 900000,
      openInterest: 200000, isComplete: true,
    }
    await writer.insertCrypto([row])
    await writer.insertCrypto([row])
    const result = await writer.query<Record<string, unknown>>(
      `SELECT COUNT(*) as cnt FROM kline_crypto WHERE symbol = 'ETH-USDT'`
    )
    expect(Number((result[0] as any).cnt)).toBe(1)
  })

  it('插入空数组不执行任何操作', async () => {
    await expect(writer.insertCrypto([])).resolves.toBeUndefined()
    await expect(writer.insertAStock([])).resolves.toBeUndefined()
  })

  it('插入 kline_a 数据', async () => {
    await writer.insertAStock([{
      instrumentId: '000001.SZ',
      dataSource: 'TICKFLOW',
      interval: '1d',
      dateClosed: '2024-01-05',
      open: 10.5, high: 11.2, low: 10.3, close: 11.0,
      volume: 1000000, amount: 11000000,
      adjustFlag: 'none',
      changeRatio: 4.76, turnoverRate: 0.5, tradeDays: 3,
    }])
    const result = await writer.query<Record<string, unknown>>(
      `SELECT * FROM kline_a WHERE instrument_id = '000001.SZ'`
    )
    expect(result).toHaveLength(1)
    expect((result[0] as any).close).toBe(11.0)
  })

  it('pytdx 专用表建表成功', async () => {
    const tables = await writer.query<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`
    )
    const names = tables.map(t => t.name)
    expect(names).toContain('pytdx_financial')
    expect(names).toContain('pytdx_xdxr')
    expect(names).toContain('pytdx_category')
  })
})
