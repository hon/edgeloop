import { LocalDataStore } from '../src/market-interface/data/src/local-store'
import { PgDataStore } from '../src/market-interface/data/src/pg-store'

async function main() {
  // 验证1: 直接查询对比
  const params = { symbol: 'OKX:BTC/USDT', interval: '1h' as const, from: 0, to: Date.now() }
  
  const pg = new PgDataStore('postgres://ta:ta_dev@localhost:5433/trading_agents')
  const pgEvents = await pg.query(params)
  console.log('PG query:', pgEvents.length, 'events')
  if (pgEvents[0]) console.log('  first:', pgEvents[0].meta.symbol, pgEvents[0].payload.close)
  await pg.close()

  const duck = new LocalDataStore('data/kline.db')
  const duckEvents = await duck.query(params)
  console.log('DuckDB query:', duckEvents.length, 'events')
  if (duckEvents[0]) console.log('  first:', duckEvents[0].meta.symbol, duckEvents[0].payload.close)
  duck.close()

  // 对比
  console.log('\n结论:', pgEvents.length === duckEvents.length ? '✅ 查询结果数量一致' : '⚠️ 不一致')
  if (pgEvents.length > 0 && duckEvents.length > 0) {
    const pgClose = pgEvents[0].payload.close
    const duckClose = duckEvents[0].payload.close
    console.log('第一条 close:', { pg: pgClose, duck: duckClose, diff: Math.abs(pgClose - duckClose) })
  }
}
main().catch(e => { console.error(e); process.exit(1) })
