import { config } from 'dotenv'
// .env 在项目根目录（与 apps/ 同级）
config({ path: '../../.env' })

import { registry } from '@hon/trading-agents/market-data'
import { TickFlowPlugin } from '@hon/trading-agents/market-data-tickflow-plugin'
import Fastify from 'fastify'
import { describe, expect, it } from 'vitest'
import { registerScannerRoutes } from './scanner-routes'
import './rules'

const skip = process.env.SKIP_INTEGRATION === '1'

describe.runIf(!skip)('POST /scan integration', () => {
  it('should scan with tickflow plugin and return results', async () => {
    if (!registry.availablePlugins().includes('tickflow')) {
      registry.register('tickflow', new TickFlowPlugin({ apiKey: process.env.TICKFLOW_API_KEY }))
    }

    const plugin = registry.create('tickflow', {})
    await plugin.connect({ apiKey: process.env.TICKFLOW_API_KEY })

    const app = Fastify()
    await registerScannerRoutes(app, plugin)
    await app.ready()

    try {
      const response = await app.inject({
        method: 'POST',
        url: '/scan',
        payload: {
          source: 'tickflow',
          symbols: ['SH:600519'],
          interval: '1d',
          from: Date.now() - 30 * 24 * 60 * 60 * 1000,
          to: Date.now(),
          rules: [{ type: 'volume_spike', params: { threshold: 1.5, window: 10 } }],
        },
      })

      expect(response.statusCode).toBe(200)
      const body = JSON.parse(response.body)
      expect(body).toHaveProperty('matched')
      expect(Array.isArray(body.matched)).toBe(true)
    } finally {
      await plugin.disconnect()
      await app.close()
    }
  }, 30000)
})
