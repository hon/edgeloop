import 'dotenv/config'
import { PytdxAdapter } from '../src/data-storage/sync-engine/src/sources/pytdx/pytdx-adapter'
import { PgWriter } from '../src/data-storage/sync-engine/src/sink/pg-writer'

async function main() {
  const pg = new PgWriter(process.env.DATABASE_URL!)
  await pg.initialize()

  const adapter = new PytdxAdapter()
  const symbols = await adapter.fetchSymbols()
  console.log(`Fetched ${symbols.length} symbols`)

  let count = 0
  for (let i = 0; i < symbols.length; i++) {
    const code = symbols[i]
    const name = adapter.getSymbolName(code)
    if (name) {
      await pg.insertStockInfo([{ instrumentId: code, dataSource: 'PYTDX', stockName: name }])
      count++
    }
    if ((i + 1) % 100 === 0) console.log(`${i + 1}/${symbols.length} inserted ${count}`)
  }

  console.log(`Done! Total: ${count}`)
  await pg.close()
}

main().catch(e => { console.error(e); process.exit(1) })
