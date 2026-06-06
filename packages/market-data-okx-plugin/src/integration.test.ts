import { describe, it, expect } from 'vitest'
import { OkxPlugin } from './plugin'
import { interval } from '@hon/trading-agents-types'

const apiKey = process.env.OKX_API_KEY
const secretKey = process.env.OKX_SECRET_KEY
const passphrase = process.env.OKX_PASSPHRASE
const credentialsReady = apiKey && secretKey && passphrase

// 代理检测：优先使用 https_proxy，其次 http_proxy
const proxyUrl = process.env.https_proxy || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.HTTP_PROXY

// 若检测到代理，用 undici ProxyAgent 创建可代理的 fetch
let proxyFetch: typeof fetch | undefined
if (proxyUrl) {
  try {
    const { ProxyAgent } = await import('undici')
    const agent = new ProxyAgent(proxyUrl)
    // 使用 undici 自身的 fetch，传入 dispatcher 选项绕过系统 DNS
    const { fetch: undiciFetch } = await import('undici')
    proxyFetch = (url: string | URL | Request, init?: RequestInit) =>
      undiciFetch(url as string | URL, { ...init, dispatcher: agent } as RequestInit & { dispatcher: unknown })
  } catch {
    // undici 未安装或代理创建失败，走默认 fetch
  }
}

const finalFetch = proxyFetch // undefined 时 OkxClient 使用全局 fetch

describe.runIf(credentialsReady)('OkxPlugin Integration', () => {
  it(
    'fetches real candle data from OKX',
    { timeout: 60_000 },
    async () => {
      const plugin = new OkxPlugin({
        apiKey: apiKey!,
        secretKey: secretKey!,
        passphrase: passphrase!,
        fetchFn: finalFetch,
      })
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
    },
  )
})
