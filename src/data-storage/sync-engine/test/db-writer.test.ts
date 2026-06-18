import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DuckDBWriter, type CryptoKlineRow } from '../src/sink/db-writer'
import { parseExpectedSchema } from '../src/sink/schema'

/** 临时数据库路径 */
function tmpDbPath(): string {
  const dir = mkdtempSync(join(tmpdir(), 'duckdb-'))
  return join(dir, 'test.db')
}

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
      interval: '1D',
      timestampStart: 1704412800000,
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

describe('Schema 迁移', () => {
  it('给缺少 data_source 列的 adjust_factor_a 补充列和唯一索引', async () => {
    // 1. 创建旧结构：adjust_factor_a 缺 data_source
    const oldDb = tmpDbPath()
    const oldWriter = new DuckDBWriter(oldDb)
    await oldWriter.query(`
      CREATE TABLE IF NOT EXISTS adjust_factor_a (
        instrument_id VARCHAR NOT NULL,
        date DATE NOT NULL,
        adj_factor DECIMAL(20,8) NOT NULL
      )
    `)

    // 验证旧表确实缺列
    const oldCols = await oldWriter.query<{ name: string }>(
      `SELECT name FROM pragma_table_info('adjust_factor_a')`
    )
    const oldColNames = oldCols.map(c => c.name)
    expect(oldColNames).not.toContain('data_source')
    oldWriter.close()

    // 2. 重新 initialize() — 应触发迁移
    const writer2 = new DuckDBWriter(oldDb)
    await writer2.initialize()

    // 3. 验证 data_source 列已补充
    const newCols = await writer2.query<{ name: string }>(
      `SELECT name FROM pragma_table_info('adjust_factor_a')`
    )
    const newColNames = newCols.map(c => c.name)
    expect(newColNames).toContain('data_source')

    // 4. 验证唯一索引已创建
    const idx = await writer2.query<{ index_name: string }>(
      `SELECT index_name FROM duckdb_indexes() WHERE table_name = 'adjust_factor_a'`
    )
    const idxNames = idx.map(i => i.index_name)
    expect(idxNames).toContain('uk_adjust_factor_a')

    writer2.close()
    rmSync(oldDb.replace('/test.db', ''), { recursive: true, force: true })
  })

  it('迁移是幂等的 — 重复 initialize() 不报错', async () => {
    const oldDb = tmpDbPath()
    const w1 = new DuckDBWriter(oldDb)
    // 创建旧结构
    await w1.query(`
      CREATE TABLE IF NOT EXISTS stock_info (
        instrument_id VARCHAR NOT NULL,
        stock_name VARCHAR,
        market VARCHAR
      )
    `)
    w1.close()

    // 第一次迁移
    const w2 = new DuckDBWriter(oldDb)
    await w2.initialize()

    // 第二次迁移 — 应不报错
    const w3 = new DuckDBWriter(oldDb)
    await expect(w3.initialize()).resolves.toBeUndefined()
    w3.close()
    w2.close()
    rmSync(oldDb.replace('/test.db', ''), { recursive: true, force: true })
  })
})
