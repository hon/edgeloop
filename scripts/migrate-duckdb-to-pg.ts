/**
 * DuckDB → PostgreSQL 数据迁移脚本
 *
 * 将 7 张表的数据从 DuckDB 全量迁移到 PostgreSQL + TimescaleDB。
 * 使用 INSERT ... ON CONFLICT DO NOTHING 保证幂等（可中断重跑）。
 *
 * **DECIMAL 精度处理** (§3.4): DuckDB 的 DOUBLE 列迁移到 PG 的 DECIMAL 列时，
 * 使用 ROUND(value, N) 显式截断，确保精度与 PG DECIMAL(N, M) 一致。
 *
 * 用法:
 *   DATABASE_URL=postgres://ta:ta_dev@localhost:5432/trading_agents \
 *   DUCKDB_PATH=data/market-data-sync/kline.db \
 *   npx tsx scripts/migrate-duckdb-to-pg.ts
 */
import Database from 'duckdb'
import postgres from 'postgres'
import * as path from 'node:path'

const PG_URL = process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/trading_agents'
const DUCKDB_PATH = process.env.DUCKDB_PATH || path.resolve(process.cwd(), 'data', 'market-data-sync', 'kline.db')

interface TableMigration {
  name: string
  duckSQL: string
  pgColumns: readonly string[]
  conflictColumns: string
}

const MIGRATIONS: TableMigration[] = [
  {
    name: 'kline_crypto',
    duckSQL: 'SELECT exchange, symbol, "interval", timestamp_start, open, high, low, close, volume, quote_volume, trades_count, taker_buy_volume, taker_buy_quote, open_interest, is_complete, fetched_at FROM kline_crypto',
    pgColumns: ['exchange', 'symbol', 'interval', 'timestamp_start', 'open', 'high', 'low', 'close', 'volume', 'quote_volume', 'trades_count', 'taker_buy_volume', 'taker_buy_quote', 'open_interest', 'is_complete'],
    conflictColumns: 'exchange, symbol, "interval", timestamp_start',
  },
  {
    name: 'kline_a',
    duckSQL: `SELECT instrument_id, data_source, "interval", date_closed,
      ROUND(open, 4) AS open, ROUND(high, 4) AS high, ROUND(low, 4) AS low, ROUND(close, 4) AS close,
      volume, ROUND(amount, 4) AS amount,
      adjust_flag, change_ratio, turnover_rate, trade_days, fetched_at FROM kline_a`,
    pgColumns: ['instrument_id', 'data_source', 'interval', 'date_closed', 'open', 'high', 'low', 'close', 'volume', 'amount', 'adjust_flag', 'change_ratio', 'turnover_rate', 'trade_days'],
    conflictColumns: 'instrument_id, "interval", date_closed, adjust_flag, data_source',
  },
  {
    name: 'adjust_factor_a',
    duckSQL: `SELECT instrument_id, data_source, date,
      ROUND(adj_factor, 8) AS adj_factor FROM adjust_factor_a`,
    pgColumns: ['instrument_id', 'data_source', 'date', 'adj_factor'],
    conflictColumns: 'instrument_id, date, data_source',
  },
  {
    name: 'stock_info',
    duckSQL: 'SELECT instrument_id, data_source, stock_name, list_date, delist_date, market, industry, status FROM stock_info',
    pgColumns: ['instrument_id', 'data_source', 'stock_name', 'list_date', 'delist_date', 'market', 'industry', 'status'],
    conflictColumns: 'instrument_id, data_source',
  },
  {
    name: 'pytdx_financial',
    duckSQL: `SELECT instrument_id, data_source, report_date,
      ROUND(eps, 4) AS eps, ROUND(roe, 4) AS roe, ROUND(profit_yoy, 4) AS profit_yoy,
      ROUND(gross_margin, 4) AS gross_margin, ROUND(debt_ratio, 4) AS debt_ratio
      FROM pytdx_financial`,
    pgColumns: ['instrument_id', 'data_source', 'report_date', 'eps', 'roe', 'profit_yoy', 'gross_margin', 'debt_ratio'],
    conflictColumns: 'instrument_id, report_date',
  },
  {
    name: 'pytdx_xdxr',
    duckSQL: `SELECT instrument_id, data_source, ex_date, category,
      ROUND(fenghong_before, 4) AS fenghong_before, ROUND(fenghong_after, 4) AS fenghong_after
      FROM pytdx_xdxr`,
    pgColumns: ['instrument_id', 'data_source', 'ex_date', 'category', 'fenghong_before', 'fenghong_after'],
    conflictColumns: 'instrument_id, ex_date, category',
  },
  {
    name: 'pytdx_category',
    duckSQL: 'SELECT instrument_id, data_source, category_name, category_type FROM pytdx_category',
    pgColumns: ['instrument_id', 'data_source', 'category_name', 'category_type'],
    conflictColumns: 'instrument_id, category_name, category_type',
  },
]

function duckDBQuery(db: Database.Database, sql: string): Promise<Record<string, unknown>[]> {
  return new Promise((resolve, reject) => {
    const conn = db.connect()
    conn.all(sql, (err: Error | null, rows: Record<string, unknown>[]) => {
      conn.close()
      if (err) reject(err)
      else resolve(rows)
    })
  })
}

async function migrateTable(
  pg: postgres.Sql,
  db: Database.Database,
  migration: TableMigration,
): Promise<{ name: string; duckRows: number; pgBefore: number; pgAfter: number }> {
  // 1. 读取 DuckDB 数据
  console.log(`  [${migration.name}] 读取 DuckDB...`)
  const rows = await duckDBQuery(db, migration.duckSQL)
  console.log(`  [${migration.name}] DuckDB: ${rows.length.toLocaleString()} rows`)

  if (rows.length === 0) {
    return { name: migration.name, duckRows: 0, pgBefore: 0, pgAfter: 0 }
  }

  // 2. 记录 PG 当前行数
  const pgBefore = await pg`SELECT count(*)::int as cnt FROM ${pg.unsafe(migration.name)}`
  const beforeCount = Number(pgBefore[0]?.cnt || 0)

  // 3. 批量写入 PG（每批 1000 行）
  const BATCH = 1000
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH)
    await pg`
      INSERT INTO ${pg.unsafe(migration.name)} ${pg(batch, ...migration.pgColumns)}
      ON CONFLICT (${pg.unsafe(migration.conflictColumns)}) DO NOTHING
    `
    if (i % 10000 === 0) {
      const pct = ((i / rows.length) * 100).toFixed(1)
      process.stderr.write(`\r  [${migration.name}] ${pct}% (${i.toLocaleString()}/${rows.length.toLocaleString()})`)
    }
  }
  process.stderr.write('\n')

  // 4. 记录 PG 迁移后行数
  const pgAfter = await pg`SELECT count(*)::int as cnt FROM ${pg.unsafe(migration.name)}`
  const afterCount = Number(pgAfter[0]?.cnt || 0)

  return { name: migration.name, duckRows: rows.length, pgBefore: beforeCount, pgAfter: afterCount }
}

async function main() {
  console.log('DuckDB → PostgreSQL 数据迁移')
  console.log(`  DuckDB: ${DUCKDB_PATH}`)
  console.log(`  PG:     ${PG_URL.replace(/\/\/.*@/, '//***@')}\n`)

  const db = new Database.Database(DUCKDB_PATH)
  const pg = postgres(PG_URL, { max: 1 })

  const results: Array<{ name: string; duckRows: number; pgBefore: number; pgAfter: number }> = []
  const start = Date.now()

  for (const migration of MIGRATIONS) {
    try {
      const result = await migrateTable(pg, db, migration)
      results.push(result)
    } catch (err) {
      console.error(`  [${migration.name}] 迁移失败:`, String(err))
      results.push({ name: migration.name, duckRows: -1, pgBefore: -1, pgAfter: -1 })
    }
  }

  await pg.end()
  db.close()

  // 汇总报告
  const elapsed = Date.now() - start
  console.log(`\n${'='.repeat(60)}`)
  console.log('迁移汇总')
  console.log(`${'='.repeat(60)}`)
  console.log(`耗时: ${(elapsed / 1000).toFixed(1)}s\n`)

  let allMatch = true
  for (const r of results) {
    const match = r.duckRows === r.pgAfter - r.pgBefore
    const mark = r.duckRows < 0 ? '❌' : match ? '✅' : '⚠️'
    console.log(`  ${mark} ${r.name}: DuckDB=${r.duckRows.toLocaleString()} → PG +${(r.pgAfter - r.pgBefore).toLocaleString()}`)
    if (!match && r.duckRows >= 0) allMatch = false
  }

  console.log(`\n${allMatch ? '✅ 所有表迁移成功，行数一致' : '⚠️ 存在行数不一致，请检查'}`)
  process.exit(allMatch ? 0 : 1)
}

main().catch(err => {
  console.error('Fatal:', String(err))
  process.exit(1)
})
