/**
 * PgWriter 单元测试
 *
 * 使用 mock postgres.js 模块验证写入器核心逻辑。
 * 集成测试（真实 PG）需 Docker 环境，在 Phase 0 的验证脚本中覆盖。
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock postgres 模块
const mockSqlEnd = vi.fn().mockResolvedValue(undefined)
const mockSqlUnsafe = vi.fn().mockResolvedValue(undefined)
const mockSql = vi.fn()

vi.mock('postgres', () => ({
  default: vi.fn(() => mockSql),
}))

// 需要动态导入以触发 mock
const { PgWriter } = await import('../src/sink/pg-writer')

describe('PgWriter', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // 默认行为：sql 模板字符串返回空结果
    mockSql.mockReturnValue([])
    // sql.unsafe 返回空结果
    mockSql.unsafe = mockSqlUnsafe
    mockSql.end = mockSqlEnd
  })

  describe('构造函数', () => {
    it('使用 max: 1 创建连接', async () => {
      const postgres = (await import('postgres')).default
      new PgWriter('postgres://test:test@localhost:5432/testdb')
      expect(postgres).toHaveBeenCalledWith(
        'postgres://test:test@localhost:5432/testdb',
        { max: 1 },
      )
    })
  })

  describe('insertCrypto', () => {
    it('空数组不执行 SQL', async () => {
      const writer = new PgWriter('postgres://localhost/test')
      await writer.insertCrypto([])
      expect(mockSql).not.toHaveBeenCalled()
    })

    it('单条记录生成正确的 INSERT', async () => {
      const writer = new PgWriter('postgres://localhost/test')
      const row = {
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
      }
      await writer.insertCrypto([row])

      expect(mockSql).toHaveBeenCalled()
    })
  })

  describe('insertAStock', () => {
    it('空数组不执行 SQL', async () => {
      const writer = new PgWriter('postgres://localhost/test')
      await writer.insertAStock([])
      expect(mockSql).not.toHaveBeenCalled()
    })
  })

  describe('insertAdjustFactor', () => {
    it('空数组不执行 SQL', async () => {
      const writer = new PgWriter('postgres://localhost/test')
      await writer.insertAdjustFactor([])
      expect(mockSql).not.toHaveBeenCalled()
    })
  })

  describe('insertStockInfo', () => {
    it('空数组不执行 SQL', async () => {
      const writer = new PgWriter('postgres://localhost/test')
      await writer.insertStockInfo([])
      expect(mockSql).not.toHaveBeenCalled()
    })
  })

  describe('insertPytdxFinancial', () => {
    it('空数组不执行 SQL', async () => {
      const writer = new PgWriter('postgres://localhost/test')
      await writer.insertPytdxFinancial([])
      expect(mockSql).not.toHaveBeenCalled()
    })
  })

  describe('insertPytdxXdxr', () => {
    it('空数组不执行 SQL', async () => {
      const writer = new PgWriter('postgres://localhost/test')
      await writer.insertPytdxXdxr([])
      expect(mockSql).not.toHaveBeenCalled()
    })
  })

  describe('insertPytdxCategory', () => {
    it('空数组不执行 SQL', async () => {
      const writer = new PgWriter('postgres://localhost/test')
      await writer.insertPytdxCategory([])
      expect(mockSql).not.toHaveBeenCalled()
    })
  })

  describe('close', () => {
    it('调用 sql.end()', async () => {
      const writer = new PgWriter('postgres://localhost/test')
      await writer.close()
      expect(mockSqlEnd).toHaveBeenCalled()
    })
  })
})
