import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DuckDBWriter } from '@hon/trading-agents/market-data-sync'
import { LocalDataSourcePlugin } from '../src/local-plugin'
import { interval } from '@hon/trading-agents-types'

describe('LocalDataSourcePlugin', () => {
  let tmpDir: string
  let dbPath: string
  let writer: DuckDBWriter
  let plugin: LocalDataSourcePlugin

  beforeEach(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'local-plugin-'))
    dbPath = join(tmpDir, 'test.db')
    writer = new DuckDBWriter(dbPath)
    await writer.initialize()

    // 插入测试数据
    await writer.insertCrypto([{
      exchange: 'OKX', symbol: 'BTC-USDT-SWAP', interval: '1h',
      timestampStart: 1700000000000,
      open: 50000, high: 51000, low: 49000, close: 50500,
      volume: 1000, quoteVolume: 50000000,
      tradesCount: 5000, takerBuyVolume: 600, takerBuyQuote: 30000000,
      openInterest: 500000, isComplete: true,
    }])

    plugin = new LocalDataSourcePlugin(dbPath)
    await plugin.connect()
  })

  afterEach(async () => {
    await plugin.disconnect()
    writer.close()
    rmSync(tmpDir, { recursive: true, force: true })
  })

  it('fetchHistorical 读取本地 crypto 数据', async () => {
    const result = await plugin.fetchHistorical({
      type: 'candle',
      symbol: 'OKX:BTC-USDT-SWAP',
      interval: interval('1h'),
      from: 1699999999999,
      to: 1700000000001,
    })
    expect(result).toHaveLength(1)
    expect(result[0].type).toBe('candle')
    if (result[0].type === 'candle') {
      expect(result[0].payload.close).toBe(50500)
    }
  })

  it('fetchHistorical 时间范围外无数据', async () => {
    const result = await plugin.fetchHistorical({
      type: 'candle',
      symbol: 'OKX:BTC-USDT-SWAP',
      interval: interval('1h'),
      from: 0,
      to: 1,
    })
    expect(result).toHaveLength(0)
  })

  it('subscribe 抛出错误', () => {
    expect(() => plugin.subscribe('BTC-USDT')).toThrow('不支持实时订阅')
  })

  it('availableSymbols 返回数据库中标的', async () => {
    const symbols = await plugin.availableSymbols()
    expect(symbols.length).toBeGreaterThan(0)
    expect(symbols.some(s => s.base === 'BTC-USDT-SWAP')).toBe(true)
  })
})
