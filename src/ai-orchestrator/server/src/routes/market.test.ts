import Fastify from 'fastify'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { registerMarketRoutes } from './market'

// Mock getDb from index.ts
const mockSql = vi.fn()
const mockDb = {
  getSql: () => mockSql,
}
vi.mock('../index', () => ({
  getDb: vi.fn(() => mockDb),
}))

describe('GET /api/v1/market/symbols', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  async function buildApp() {
    const app = Fastify()
    await registerMarketRoutes(app)
    await app.ready()
    return app
  }

  it('缺少 source 参数时返回 400', async () => {
    const app = await buildApp()
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/market/symbols',
    })
    expect(res.statusCode).toBe(400)
    const body = JSON.parse(res.body)
    expect(body.error).toContain('source')
    await app.close()
  })

  it('数据库未初始化时返回 503', async () => {
    const { getDb } = await import('../index')
    vi.mocked(getDb).mockReturnValueOnce(undefined)

    const app = await buildApp()
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/market/symbols?source=OKX',
    })
    expect(res.statusCode).toBe(503)
    await app.close()
  })

  it('成功查询 crypto 数据源返回标的列表', async () => {
    const cryptoRows = [
      { exchange: 'OKX', symbol: 'BTC-USDT-SWAP' },
      { exchange: 'OKX', symbol: 'ETH-USDT-SWAP' },
    ]
    // First call → kline_crypto query, second call → kline_a query (empty)
    mockSql.mockResolvedValueOnce(cryptoRows)
    mockSql.mockResolvedValueOnce([])

    const app = await buildApp()
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/market/symbols?source=OKX',
    })
    expect(res.statusCode).toBe(200)
    const body = JSON.parse(res.body)
    expect(body).toHaveProperty('symbols')
    expect(body.symbols).toHaveLength(2)
    expect(body.symbols[0]).toEqual({ exchange: 'OKX', symbol: 'BTC-USDT-SWAP' })
    expect(body.symbols[1]).toEqual({ exchange: 'OKX', symbol: 'ETH-USDT-SWAP' })
    await app.close()
  })

  it('成功查询 A 股数据源返回标的列表', async () => {
    // First call → kline_crypto query (empty), second call → kline_a query
    mockSql.mockResolvedValueOnce([])
    mockSql.mockResolvedValueOnce([
      { instrument_id: '600519' },
      { instrument_id: '000001' },
    ])

    const app = await buildApp()
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/market/symbols?source=PYTDX',
    })
    expect(res.statusCode).toBe(200)
    const body = JSON.parse(res.body)
    expect(body.symbols).toHaveLength(2)
    expect(body.symbols[0]).toEqual({ exchange: 'PYTDX', symbol: '600519' })
    await app.close()
  })

  it('指定 source 无数据时返回空列表', async () => {
    mockSql.mockResolvedValueOnce([])
    mockSql.mockResolvedValueOnce([])

    const app = await buildApp()
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/market/symbols?source=UNKNOWN',
    })
    expect(res.statusCode).toBe(200)
    const body = JSON.parse(res.body)
    expect(body.symbols).toEqual([])
    await app.close()
  })

  it('数据库查询异常时返回 500', async () => {
    mockSql.mockRejectedValue(new Error('connection lost'))

    const app = await buildApp()
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/market/symbols?source=OKX',
    })
    expect(res.statusCode).toBe(500)
    await app.close()
  })
})
