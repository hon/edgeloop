/**
 * Phase 0 测试数据生成器
 *
 * 生成 crypto K 线测试数据并写入 DuckDB 和 PG，
 * 确保两端的输入数据集完全一致，用于后续精度和性能对比。
 *
 * 用法:
 *   npx tsx scripts/phase0-data-gen.ts --rows 100000
 *   npx tsx scripts/phase0-data-gen.ts --quick
 *   npx tsx scripts/phase0-data-gen.ts --seed 42 --rows 50000
 */

import { Database } from 'duckdb'
import postgres from 'postgres'
import * as path from 'node:path'
import * as fs from 'node:fs'

// ============================================================
// 简易 LCG 伪随机数生成器（种子可复现）
// ============================================================
class PRNG {
  private state: number

  constructor(seed: number) {
    this.state = seed
  }

  /** 返回 [0, 1) 之间的浮点数 */
  next(): number {
    this.state = (this.state * 48271) % 2147483647
    return (this.state - 1) / 2147483646
  }

  /** 返回 [min, max] 之间的整数 */
  nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min
  }

  /** 返回正态分布近似的随机数（Box-Muller） */
  nextGaussian(mean: number, stddev: number): number {
    const u1 = this.next()
    const u2 = this.next()
    const z = Math.sqrt(-2 * Math.log(u1 || 0.0001)) * Math.cos(2 * Math.PI * u2)
    return mean + z * stddev
  }
}

// ============================================================
// 数据行类型（与 schema.ts 中的 CryptoKlineRow 接口对齐）
// ============================================================
interface CryptoRow {
  exchange: string
  symbol: string
  interval: string
  timestamp_start: number
  open: number
  high: number
  low: number
  close: number
  volume: number
  quote_volume: number
  trades_count: number
  taker_buy_volume: number
  taker_buy_quote: number
  open_interest: number
  is_complete: boolean
}

// ============================================================
// 配置
// ============================================================
const DEFAULT_SYMBOLS = [
  { exchange: 'OKX', symbol: 'BTC/USDT' },
  { exchange: 'OKX', symbol: 'ETH/USDT' },
  { exchange: 'OKX', symbol: 'SOL/USDT' },
  { exchange: 'OKX', symbol: 'BNB/USDT' },
  { exchange: 'OKX', symbol: 'XRP/USDT' },
  { exchange: 'OKX', symbol: 'DOGE/USDT' },
  { exchange: 'OKX', symbol: 'ADA/USDT' },
  { exchange: 'OKX', symbol: 'AVAX/USDT' },
  { exchange: 'OKX', symbol: 'DOT/USDT' },
  { exchange: 'OKX', symbol: 'LINK/USDT' },
]

const DEFAULT_INTERVALS = ['1m', '5m', '15m', '1h', '4h', '1D']

function parseArgs(): { rows: number; seed: number; quick: boolean } {
  const args = process.argv.slice(2)
  let rows = 100000
  let seed = 42
  let quick = false

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--rows' && args[i + 1]) {
      rows = parseInt(args[++i], 10)
    } else if (args[i] === '--seed' && args[i + 1]) {
      seed = parseInt(args[++i], 10)
    } else if (args[i] === '--quick') {
      quick = true
    }
  }

  if (quick) rows = 10000

  return { rows, seed, quick }
}

// ============================================================
// 数据生成
// ============================================================
function generateCryptoData(config: { rows: number; seed: number }): CryptoRow[] {
  const { rows, seed } = config
  const rng = new PRNG(seed)
  const rows2: CryptoRow[] = []

  // 预分配 tickers 和 intervals
  const symbols = DEFAULT_SYMBOLS
  const intervals = DEFAULT_INTERVALS

  // 基础价格（2024 年初近似值）
  const basePrices: Record<string, number> = {
    'BTC/USDT': 44000,
    'ETH/USDT': 2300,
    'SOL/USDT': 100,
    'BNB/USDT': 300,
    'XRP/USDT': 0.6,
    'DOGE/USDT': 0.08,
    'ADA/USDT': 0.5,
    'AVAX/USDT': 35,
    'DOT/USDT': 7,
    'LINK/USDT': 15,
  }

  // 模拟价格随机游走（每个 symbol 维护自己的价格状态）
  const prices: Record<string, number> = { ...basePrices }

  const baseTime = new Date('2024-01-01T00:00:00Z').getTime()

  for (let i = 0; i < rows; i++) {
    const symIdx = i % symbols.length
    const intIdx = Math.floor(i / symbols.length) % intervals.length
    const sym = symbols[symIdx]
    const interval = intervals[intIdx]

    const price = prices[sym.symbol]
    // 价格随机游走（日波动率约 2%，分钟级缩放到对应区间）
    const intervalMinutes = parseIntervalMinutes(interval)
    const volatilityScale = Math.sqrt(intervalMinutes / 1440) // 日波动率归一化
    const dailyVol = 0.02
    const changeRate = rng.nextGaussian(0, dailyVol * volatilityScale)

    const open = price
    const close = price * (1 + changeRate)
    // high >= max(open, close), low <= min(open, close)
    const spread = Math.abs(close - open) * (0.3 + rng.next() * 0.7)
    const high = Math.max(open, close) + spread * rng.next()
    const low = Math.min(open, close) - spread * rng.next()

    // 更新游走价格
    prices[sym.symbol] = close

    // 成交量（对数正态分布）
    const baseVolume = sym.symbol === 'BTC/USDT' ? 100 : sym.symbol === 'ETH/USDT' ? 500 : 5000
    const volume = Math.abs(rng.nextGaussian(baseVolume, baseVolume * 0.5))
    const quoteVolume = volume * close
    const tradesCount = rng.nextInt(100, 5000)
    const takerBuyVolume = volume * (0.3 + rng.next() * 0.4)
    const takerBuyQuote = takerBuyVolume * close

    // 持仓量（对数正态分布，BTC 最大）
    const baseOI = sym.symbol === 'BTC/USDT' ? 1000000000 : sym.symbol === 'ETH/USDT' ? 500000000 : 50000000
    const openInterest = Math.abs(rng.nextGaussian(baseOI, baseOI * 0.1))

    // 时间戳（单调递增，按 interval 步进）
    const tsOffset = Math.floor(i / symbols.length) * intervalMinutes * 60000
    const timestampStart = baseTime + tsOffset

    // 边界情况：每 1000 行插入一些极端值
    const isEdgeCase = i % 1000 === 0

    rows2.push({
      exchange: sym.exchange,
      symbol: sym.symbol,
      interval,
      timestamp_start: timestampStart,
      open: isEdgeCase && rng.next() < 0.3 ? 0.0001 : open,
      high: isEdgeCase && rng.next() < 0.3 ? 0.0001 : high,
      low: isEdgeCase && rng.next() < 0.3 ? 0.0001 : low,
      close: isEdgeCase && rng.next() < 0.3 ? 0.0001 : close,
      volume: isEdgeCase && rng.next() < 0.2 ? 0 : volume,
      quote_volume: quoteVolume,
      trades_count: tradesCount,
      taker_buy_volume: takerBuyVolume,
      taker_buy_quote: takerBuyQuote,
      open_interest: openInterest,
      is_complete: i % 3 !== 0, // 2/3 完整
    })
  }

  return rows2
}

function parseIntervalMinutes(interval: string): number {
  const num = parseInt(interval)
  const unit = interval.replace(/[0-9]/g, '')
  switch (unit) {
    case 'm': return num
    case 'h': return num * 60
    case 'D': return num * 1440
    case 'W': return num * 10080
    case 'M': return num * 43200
    default: return 1
  }
}

// ============================================================
// DuckDB 写入
// ============================================================
async function writeDuckDB(rows: CryptoRow[], dbPath: string): Promise<number> {
  const db = new Database(dbPath)
  const conn = db.connect()

  // 建表（幂等）
  const createSQL = `
    CREATE TABLE IF NOT EXISTS kline_crypto (
        exchange         VARCHAR NOT NULL,
        symbol           VARCHAR NOT NULL,
        "interval"       VARCHAR NOT NULL,
        timestamp_start  BIGINT  NOT NULL,
        open             DOUBLE  NOT NULL,
        high             DOUBLE  NOT NULL,
        low              DOUBLE  NOT NULL,
        close            DOUBLE  NOT NULL,
        volume           DOUBLE  NOT NULL,
        quote_volume     DOUBLE  DEFAULT 0,
        trades_count     BIGINT  DEFAULT 0,
        taker_buy_volume DOUBLE  DEFAULT 0,
        taker_buy_quote  DOUBLE  DEFAULT 0,
        open_interest    DOUBLE  DEFAULT 0,
        is_complete      BOOLEAN DEFAULT TRUE,
        fetched_at       TIMESTAMP DEFAULT now(),
        UNIQUE (exchange, symbol, "interval", timestamp_start)
    );
  `

  await new Promise<void>((resolve, reject) => {
    conn.run(createSQL, (err: Error | null) => {
      if (err) reject(err)
      else resolve()
    })
  })

  // 批量插入（1000 行一批）
  const BATCH_SIZE = 1000
  let inserted = 0

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE)
    for (const row of batch) {
      try {
        await new Promise<void>((resolve, reject) => {
          conn.run(
            `INSERT INTO kline_crypto
              (exchange, symbol, "interval", timestamp_start,
               open, high, low, close, volume,
               quote_volume, trades_count, taker_buy_volume, taker_buy_quote,
               open_interest, is_complete)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            row.exchange, row.symbol, row.interval, row.timestamp_start,
            row.open, row.high, row.low, row.close, row.volume,
            row.quote_volume, row.trades_count, row.taker_buy_volume, row.taker_buy_quote,
            row.open_interest, row.is_complete,
            (err: Error | null) => {
              if (err) {
                if (/duplicate|unique|constraint/i.test(err.message)) {
                  resolve()
                } else {
                  reject(err)
                }
              } else {
                resolve()
              }
            }
          )
        })
        inserted++
      } catch (err) {
        // 非约束冲突的写入错误（如网络断开、类型不匹配、连接关闭）
        process.stderr.write(`\n  DuckDB 单行写入异常 (offset=${i}): ${String(err)}\n`)
      }
    }

    if ((i / BATCH_SIZE) % 10 === 0) {
      const pct = ((i / rows.length) * 100).toFixed(1)
      process.stderr.write(`\r  DuckDB: ${pct}% (${i}/${rows.length})`)
    }
  }

  process.stderr.write('\n')
  conn.close()
  db.close()
  return inserted
}

// ============================================================
// PG 写入
// ============================================================
async function writePG(rows: CryptoRow[], pgUrl: string): Promise<number> {
  const sql = postgres(pgUrl, { max: 1 })

  // 建表（幂等 — 依赖已执行的 migrations/001-init.sql）
  // 此处不再重复建表，假设 migration 已运行

  const columns = [
    'exchange', 'symbol', 'interval', 'timestamp_start',
    'open', 'high', 'low', 'close', 'volume',
    'quote_volume', 'trades_count', 'taker_buy_volume', 'taker_buy_quote',
    'open_interest', 'is_complete',
  ] as const

  const BATCH_SIZE = 1000
  let inserted = 0

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE)
    try {
      const result = await sql`
        INSERT INTO kline_crypto ${sql(batch, ...columns)}
        ON CONFLICT (exchange, symbol, "interval", timestamp_start) DO NOTHING
      `
      inserted += result.count
    } catch (err) {
      console.error(`PG 批量写入失败 (offset=${i}):`, String(err))
      throw err
    }

    if ((i / BATCH_SIZE) % 10 === 0) {
      const pct = ((i / rows.length) * 100).toFixed(1)
      process.stderr.write(`\r  PG: ${pct}% (${i}/${rows.length})`)
    }
  }

  process.stderr.write('\n')
  await sql.end()
  return inserted
}

// ============================================================
// 主入口
// ============================================================
async function main(): Promise<void> {
  const config = parseArgs()
  console.log(`Phase 0 数据生成器`)
  console.log(`  行数: ${config.rows.toLocaleString()}`)
  console.log(`  种子: ${config.seed}`)
  console.log(`  模式: ${config.quick ? '快速（10k 行）' : '标准'}`)

  // 生成数据
  const startGen = Date.now()
  const rows = generateCryptoData(config)
  const genMs = Date.now() - startGen
  console.log(`  生成耗时: ${genMs}ms`)
  console.log(`  唯一 symbol 数: ${new Set(rows.map(r => r.symbol)).size}`)
  console.log(`  唯一 interval 数: ${new Set(rows.map(r => r.interval)).size}`)

  // DuckDB 写入
  const dbPath = process.env.DUCKDB_PATH || path.resolve(process.cwd(), 'data', 'kline.db')
  const dbDir = path.dirname(dbPath)
  if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true })

  console.log(`\n写入 DuckDB: ${dbPath}`)
  const startDuck = Date.now()
  const duckInserted = await writeDuckDB(rows, dbPath)
  const duckMs = Date.now() - startDuck
  console.log(`  DuckDB 写入: ${duckInserted.toLocaleString()} 行, ${duckMs}ms`)

  // PG 写入
  const pgUrl = process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/trading_agents'
  console.log(`\n写入 PostgreSQL: ${pgUrl.replace(/\/\/.*@/, '//***@')}`)
  const startPG = Date.now()
  const pgInserted = await writePG(rows, pgUrl)
  const pgMs = Date.now() - startPG
  console.log(`  PG 写入: ${pgInserted.toLocaleString()} 行, ${pgMs}ms`)

  // 汇总
  const totalMs = Date.now() - startGen
  console.log(`\n完成！总耗时: ${totalMs}ms (${(totalMs / 1000).toFixed(1)}s)`)
  console.log(`  DuckDB: ${duckInserted.toLocaleString()} rows, ${duckMs}ms, ${(duckInserted / (duckMs / 1000)).toFixed(0)} rows/s`)
  console.log(`  PG:     ${pgInserted.toLocaleString()} rows, ${pgMs}ms, ${(pgInserted / (pgMs / 1000)).toFixed(0)} rows/s`)
}

main().catch(err => {
  console.error('Fatal:', String(err))
  process.exit(1)
})
