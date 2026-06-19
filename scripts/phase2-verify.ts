import { LocalDataStore, PgDataStore } from '../src/market-interface/data/src'
import { performScan } from '../src/strategy-signal/scanner/server/scanner-service'
import type { ScanRuleConfig } from '../src/strategy-signal/scanner/server/types'

async function main() {
  const rules: ScanRuleConfig[] = [
    { type: 'rsi', params: { period: 14, oversold: 100, overbought: 0 } },
  ]

  const params = {
    symbols: ['OKX:BTC/USDT'],
    interval: '1h' as const,
    from: 0,
    to: Date.now(),
    rules,
  }

  // PG 端
  console.log('=== PG 端扫描 ===')
  const pgStore = new PgDataStore('postgres://ta:ta_dev@localhost:5433/trading_agents')
  const pgResults = await performScan(pgStore as any, params)
  console.log(`PG: ${pgResults.matched.length} 条匹配结果`)
  for (const r of pgResults.matched.slice(0, 3)) {
    console.log(`  ${r.symbol}: ${Object.keys(r.evidence).join(',')} (${r.interval})`)
  }
  await pgStore.close()

  // DuckDB 端
  console.log('\n=== DuckDB 端扫描 ===')
  const duckStore = new LocalDataStore('data/kline.db')
  const duckResults = await performScan(duckStore as any, params)
  console.log(`DuckDB: ${duckResults.matched.length} 条匹配结果`)
  for (const r of duckResults.matched.slice(0, 3)) {
    console.log(`  ${r.symbol}: ${Object.keys(r.evidence).join(',')} (${r.interval})`)
  }
  duckStore.close()

  // 对比
  console.log('\n=== 对比 ===')
  if (pgResults.matched.length === duckResults.matched.length) {
    console.log('✅ 扫描结果数量一致:', pgResults.matched.length)
  } else {
    console.log(`⚠️ 数量不一致: PG=${pgResults.length} vs DuckDB=${duckResults.length}`)
  }
}
main().catch(e => { console.error(e); process.exit(1) })
