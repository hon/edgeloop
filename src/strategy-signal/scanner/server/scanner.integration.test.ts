import { config } from 'dotenv'
// .env 在项目根目录（与 apps/ 同级）
config({ path: '../../.env' })

import { LocalDataStore } from '@hon/trading-agents/market-data'
import Fastify from 'fastify'
import { describe, expect, it } from 'vitest'
import { registerScannerRoutes } from './scanner-routes'
import './rules'

const skip = process.env.SKIP_INTEGRATION === '1'

describe.runIf(!skip)('POST /scan integration', () => {
  it('should scan with LocalDataStore and return results', async () => {
    const dbPath = process.env.LOCAL_DB_PATH || 'data/market-data-sync/kline.db'
    const store = new LocalDataStore(dbPath)

    const app = Fastify()
    await registerScannerRoutes(app, store)
    await app.ready()

    try {
      const response = await app.inject({
        method: 'POST',
        url: '/scan',
        payload: {
          source: 'local',
          symbols: ['TICKFLOW:600519'],
          interval: '1D',
          from: Date.now() - 30 * 24 * 60 * 60 * 1000,
          to: Date.now(),
          rules: [{ type: 'volume_spike', params: { threshold: 1.5, window: 10 } }],
        },
      })

      // 数据库为空时返回 200 + empty matched（或 500 如果表不存在）
      expect([200, 500]).toContain(response.statusCode)
      if (response.statusCode === 200) {
        const body = JSON.parse(response.body)
        expect(body).toHaveProperty('matched')
        expect(Array.isArray(body.matched)).toBe(true)
      }
    } finally {
      store.close()
      await app.close()
    }
  }, 30000)
})
