/**
 * 验证 TickFlow 数据源连接
 * 用法: TICKFLOW_API_KEY=tk_xxx npx tsx scripts/verify-connection.ts
 */
import { TickFlowPlugin } from '../src/plugin'

async function main() {
  const apiKey = process.env.TICKFLOW_API_KEY
  const plugin = new TickFlowPlugin({ apiKey })

  console.log('1. 连接 TickFlow...')
  await plugin.connect({})
  console.log('   ✓ 连接成功')

  console.log('2. 获取 A 股标的列表（SH + SZ 交易所）...')
  const symbols = await plugin.availableSymbols()
  console.log(`   ✓ 共 ${symbols.length} 只股票`)
  console.log(`   沪市示例:`, symbols.filter((s) => s.exchange === 'SH').slice(0, 3))
  console.log(`   深市示例:`, symbols.filter((s) => s.exchange === 'SZ').slice(0, 3))

  console.log('3. 拉取日K线历史数据...')
  const candles = await plugin.fetchHistorical({
    type: 'candle',
    symbol: '600000.SH',
    interval: '1d' as any,
    from: Date.now() - 30 * 24 * 60 * 60 * 1000,
    to: Date.now(),
  })
  console.log(`   ✓ 获取到 ${candles.length} 根 K 线`)
  if (candles.length > 0) {
    const last = candles[candles.length - 1]
    console.log(`   最新 K 线:`, last.payload)
  }

  console.log('\n全部验证通过 ✓')
}

main().catch((err) => {
  console.error('验证失败:', err)
  process.exit(1)
})
