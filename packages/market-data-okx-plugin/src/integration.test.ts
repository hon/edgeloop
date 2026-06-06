import { describe, it, expect } from 'vitest'
import { OkxPlugin } from './plugin'
import { interval } from '@hon/trading-agents-types'

const apiKey = process.env.OKX_API_KEY
const secretKey = process.env.OKX_SECRET_KEY
const passphrase = process.env.OKX_PASSPHRASE

// 集成测试需要:
// 1. .env 中配置 OKX_API_KEY / OKX_SECRET_KEY / OKX_PASSPHRASE
// 2. Node.js 能直连 www.okx.com:443（无需代理）
//
// 注意: 你的环境 DNS 将 www.okx.com 解析为 169.254.0.2（代理假地址），
// 而 Node.js 内置 fetch 不自动读取 https_proxy 环境变量，因此集成测试会跳过。
// 解决方式: 配置 Node.js 代理（如 undici.ProxyAgent）或 CI 环境运行。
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
