import { describe, it, expect } from 'vitest'
import { OkxPlugin } from './plugin'
import { interval } from '@hon/trading-agents-types'

const apiKey = process.env.OKX_API_KEY
const secretKey = process.env.OKX_SECRET_KEY
const passphrase = process.env.OKX_PASSPHRASE

describe.runIf(apiKey && secretKey && passphrase)('OkxPlugin Integration', () => {
  it('fetches real candle data from OKX', async () => {
    const plugin = new OkxPlugin({ apiKey: apiKey!, secretKey: secretKey!, passphrase: passphrase! })
    await plugin.connect({})
    const result = await plugin.fetchHistorical({
      type: 'candle',
      symbol: 'OKX:BTC-USDT-SWAP',
      from: Date.now() - 86400000 * 7,
      to: Date.now(),
      interval: interval('1h'),
    })
    expect(result.length).toBeGreaterThan(0)
    expect(result[0].type).toBe('candle')
  }, 30000)
})
