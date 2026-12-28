/**
 * DataStore 集成测试
 *
 * 使用独立测试数据库策略：
 * - beforeAll: 创建独立测试数据库 + 执行迁移
 * - afterAll: 销毁测试数据库
 * - beforeEach: 清理数据（DELETE for Hypertable, TRUNCATE for 普通表）
 *
 * @see {@link ../../openspec/specs/global/postgresql-timescaledb-migration.md#71-测试隔离 | 迁移设计 §7.1}
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import postgres from 'postgres'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { DataStore } from '../src/data-store'

const ADMIN_URL = 'postgres://ta:ta_dev@localhost:5433/edgeloop'
const TEST_DB = `edgeloop_test_${Date.now()}_${process.pid}`
const TEST_DB_URL = `postgres://ta:ta_dev@localhost:5433/${TEST_DB}`

let store: DataStore
let adminSql: postgres.Sql

beforeAll(async () => {
  // 创建独立测试数据库
  adminSql = postgres(ADMIN_URL)
  await adminSql.unsafe(`CREATE DATABASE ${TEST_DB}`)
  await adminSql.end()

  // 连接测试库并按序执行全部迁移（与新库迁移机制保持一致）
  const testSql = postgres(TEST_DB_URL)
  try {
    const migrationsDir = path.resolve(__dirname, '..', '..', '..', 'data-storage', 'sync-engine', 'migrations')
    const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()
    for (const file of files) {
      await testSql.unsafe(fs.readFileSync(path.join(migrationsDir, file), 'utf-8'))
    }
  } finally {
    await testSql.end()
  }

  store = new DataStore(TEST_DB_URL)
}, 30000)

afterAll(async () => {
  await store.close()
  // 销毁测试数据库
  const destroySql = postgres(ADMIN_URL)
  await destroySql.unsafe(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE)`)
  await destroySql.end()
}, 15000)

beforeEach(async () => {
  // 清空数据：普通表 TRUNCATE，Hypertable DELETE
  const sql = postgres(TEST_DB_URL)
  await sql.unsafe('TRUNCATE stock_info, pytdx_category RESTART IDENTITY CASCADE')
  await sql.unsafe('DELETE FROM kline_crypto')
  await sql.unsafe('DELETE FROM kline_a')
  await sql.unsafe('DELETE FROM adjust_factor_a')
  await sql.unsafe('DELETE FROM pytdx_financial')
  await sql.unsafe('DELETE FROM pytdx_xdxr')
  await sql.end()
}, 10000)

describe('DataStore', () => {
  describe('query', () => {
    it('空结果返回空数组', async () => {
      const events = await store.query({
        symbol: 'OKX:BTC/USDT', interval: '1h', from: 0, to: Date.now(),
      })
      expect(events).toEqual([])
    })

    it('能查询到已写入的 crypto K 线', async () => {
      // 先写入测试数据
      const pg = postgres(TEST_DB_URL)
      await pg`
        INSERT INTO kline_crypto (exchange, symbol, "interval", timestamp_start, open, high, low, close, volume, is_complete)
        VALUES ('OKX', 'BTC/USDT', '1h', 1700000000000, 44000, 44100, 43900, 44050, 100, TRUE)
      `
      await pg.end()

      const events = await store.query({
        symbol: 'OKX:BTC/USDT', interval: '1h', from: 0, to: Date.now(),
      })
      expect(events.length).toBe(1)
      expect(events[0].type).toBe('candle')
      expect(events[0].meta.symbol).toBe('OKX:BTC/USDT')
      expect(events[0].payload.open).toBe(44000)
      expect(events[0].payload.close).toBe(44050)
    })
  })

  describe('batch', () => {
    it('支持批量查询', async () => {
      const results = await store.batch([])
      expect(results).toEqual([])
    })
  })

  describe('getAvailableSymbols', () => {
    it('返回空列表当无数据时', async () => {
      const symbols = await store.getAvailableSymbols({ kind: 'crypto' })
      expect(symbols).toEqual([])
    })

    it('按 source 过滤 crypto 交易对', async () => {
      const pg = postgres(TEST_DB_URL)
      await pg`
        INSERT INTO kline_crypto (exchange, symbol, "interval", timestamp_start, open, high, low, close, volume, is_complete)
        VALUES ('OKX', 'BTC/USDT', '1h', 1700000000000, 44000, 44100, 43900, 44050, 100, TRUE)
      `
      await pg.end()

      const symbols = await store.getAvailableSymbols({ kind: 'crypto', source: 'OKX' })
      expect(symbols.length).toBe(1)
      expect(symbols[0]).toEqual({ exchange: 'OKX', base: 'BTC/USDT' })
    })
  })

  describe('getSyncStatus', () => {
    it('返回空列表当无数据时', async () => {
      const status = await store.getSyncStatus()
      expect(status).toEqual([])
    })
  })

  describe('close', () => {
    it('关闭后 query 抛出错误', async () => {
      const s = new DataStore(TEST_DB_URL)
      await s.close()
      await expect(s.query({ symbol: 'OKX:BTC/USDT', interval: '1h', from: 0, to: Date.now() }))
        .rejects.toThrow('DataStore 已关闭')
    })
  })
})
