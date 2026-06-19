import { PgDataStore } from '../src/market-interface/data/src/pg-store'
async function main() {
  const store = new PgDataStore('postgres://ta:ta_dev@localhost:5433/trading_agents')
  const events = await store.query({ symbol: 'OKX:BTC/USDT', interval: '1h', from: 0, to: Date.now() })
  console.log('Query result:', events.length, 'events')
  if (events.length > 0) console.log('First:', events[0].type, events[0].meta.symbol)
  const symbols = await store.getAvailableSymbols({ kind: 'crypto', source: 'OKX' })
  console.log('Symbols:', symbols.length)
  await store.close()
  console.log('PgDataStore ✅ PASS')
}
main().catch(e => { console.error(e); process.exit(1) })
