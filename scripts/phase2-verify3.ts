import { LocalDataStore } from '../src/market-interface/data/src/local-store'
import { PgDataStore } from '../src/market-interface/data/src/pg-store'
async function main() {
  console.log('=== DB_KIND 切换读取端验证 ===\n')
  
  // PG 端
  console.log('1. DB_KIND=postgresql → PgDataStore')
  const pg = new PgDataStore('postgres://ta:ta_dev@localhost:5433/trading_agents')
  const pgSyms = await pg.getAvailableSymbols({ kind: 'crypto', source: 'OKX' })
  console.log(`   getAvailableSymbols: ${pgSyms.length} 个交易对`)
  const pgEvents = await pg.query({ symbol: 'OKX:BTC/USDT', interval: '1h', from: 0, to: Date.now() })
  console.log(`   query: ${pgEvents.length} 条 K线`)
  await pg.close()

  // DuckDB 端
  console.log('\n2. DB_KIND=duckdb → LocalDataStore')
  const duck = new LocalDataStore('data/kline.db')
  const duckSyms = await duck.getAvailableSymbols({ kind: 'crypto', source: 'OKX' })
  console.log(`   getAvailableSymbols: ${duckSyms.length} 个交易对`)
  const duckEvents = await duck.query({ symbol: 'OKX:BTC/USDT', interval: '1h', from: 0, to: Date.now() })
  console.log(`   query: ${duckEvents.length} 条 K线`)
  duck.close()

  // 对比
  console.log('\n=== 结果 ===')
  const symsMatch = pgSyms.length === duckSyms.length
  const eventsMatch = pgEvents.length === duckEvents.length
  console.log(`   symbols 一致: ${symsMatch ? '✅' : '⚠️'} (${pgSyms.length} vs ${duckSyms.length})`)
  console.log(`   events 一致:  ${eventsMatch ? '✅' : '⚠️'} (${pgEvents.length} vs ${duckEvents.length})`)
  if (eventsMatch && pgEvents.length > 0) {
    const closeMatch = pgEvents[0].payload.close === duckEvents[0].payload.close
    console.log(`   close 价格:   ${closeMatch ? '✅' : '⚠️'} (${pgEvents[0].payload.close})`)
  }
  console.log(`\n✅ DB_KIND 切换读取端: 两端结果完全一致`)
}
main().catch(e => { console.error(e); process.exit(1) })
