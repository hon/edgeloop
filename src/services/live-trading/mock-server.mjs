/**
 * 极简 mock 服务 — 模拟 live-trading /api/trade/fills 端点
 * 用于开发环境，无需 Rust 引擎即可查看交易台账页面
 */
import Fastify from 'fastify'

const PORT = 3010
const app = Fastify({ logger: false })

app.get('/api/trade/health', async () => ({ status: 'ok', timestamp: Date.now() }))

app.get('/api/trade/fills', async (request) => {
  const { begin, exchange } = request.query
  const from = begin ? parseInt(begin, 10) : Date.now() - 86400000 * 30
  const symbols = ['BTC-USDT-SWAP', 'ETH-USDT-SWAP', 'SOL-USDT-SWAP', 'DOGE-USDT-SWAP']
  const sides = ['buy', 'sell']
  const fills = []
  let ts = from
  for (let i = 0; i < 20; i++) {
    const instId = symbols[i % symbols.length]
    const side = sides[i % 2]
    const px = instId === 'BTC-USDT-SWAP' ? (side === 'buy' ? 68000 + Math.random() * 500 : 68500 + Math.random() * 500)
      : instId === 'ETH-USDT-SWAP' ? 3400 + Math.random() * 100
      : instId === 'SOL-USDT-SWAP' ? 140 + Math.random() * 10
      : 0.12 + Math.random() * 0.02
    const qty = instId === 'BTC-USDT-SWAP' ? 0.1 + Math.random() * 0.3
      : instId === 'ETH-USDT-SWAP' ? 1 + Math.random() * 3
      : 10 + Math.random() * 50
    const pnl = side === 'sell' ? (Math.random() - 0.35) * 100 : (Math.random() - 0.65) * 100
    ts += 3600000 + Math.random() * 7200000
    if (ts > from + 86400000 * 31) break
    fills.push({
      instId,
      side,
      fillPx: px.toFixed(2),
      fillQty: qty.toFixed(4),
      fee: (px * qty * 0.0005).toFixed(4),
      pnl: pnl.toFixed(2),
      fillTime: Math.min(ts, Date.now()),
    })
  }
  return { fills }
})

app.listen({ port: PORT, host: '0.0.0.0' }).then(() => {
  console.log(`mock live-trading server running on :${PORT}`)
})
