/**
 * Phase 0 验证脚本
 *
 * 对 PostgreSQL + TimescaleDB schema 执行兼容性预验证，
 * 涵盖 6 项检查（对应迁移计划 §6.0 的 0.1~0.6）。
 *
 * 用法:
 *   npx tsx scripts/phase0-verify.ts                  # 运行全部检查
 *   npx tsx scripts/phase0-verify.ts --task 2,3       # 只运行指定检查
 *   npx tsx scripts/phase0-verify.ts --rows 10000     # 指定数据行数
 */

import { Database } from 'duckdb'
import postgres from 'postgres'
import * as path from 'node:path'
import * as fs from 'node:fs'

// ============================================================
// 类型
// ============================================================
interface CheckResult {
  /** 检查编号 (0.1 ~ 0.6) */
  id: string
  /** 检查名称 */
  name: string
  /** 状态 */
  status: 'PASS' | 'FAIL' | 'SKIP' | 'WARN'
  /** 耗时 (ms) */
  durationMs: number
  /** 详细数据 */
  details: Record<string, unknown>
  /** 错误信息（如果有） */
  error?: string
}

interface VerificationReport {
  generatedAt: string
  summary: {
    total: number
    pass: number
    fail: number
    skip: number
    warn: number
    totalDurationMs: number
  }
  checks: CheckResult[]
}

// ============================================================
// 工具函数
// ============================================================
function parseArgs(): { tasks?: number[]; rows: number } {
  const args = process.argv.slice(2)
  let tasks: number[] | undefined
  let rows = 10000 // 验证时用较少数据

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--task' && args[i + 1]) {
      tasks = args[++i].split(',').map(Number)
    } else if (args[i] === '--rows' && args[i + 1]) {
      rows = parseInt(args[++i], 10)
    }
  }

  return { tasks, rows }
}

function duckDBQuery(db: Database, sql: string): Promise<Record<string, unknown>[]> {
  return new Promise((resolve, reject) => {
    const conn = db.connect()
    conn.all(sql, (err: Error | null, rows: Record<string, unknown>[]) => {
      conn.close()
      if (err) reject(err)
      else resolve(rows)
    })
  })
}

function duckDBExec(db: Database, sql: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const conn = db.connect()
    conn.run(sql, (err: Error | null) => {
      conn.close()
      if (err) reject(err)
      else resolve()
    })
  })
}

function relativeError(a: number, b: number): number {
  if (a === 0 && b === 0) return 0
  const denom = Math.max(Math.abs(a), Math.abs(b), 1e-10)
  return Math.abs(a - b) / denom
}

function formatMs(ms: number): string {
  if (ms < 1000) return `${ms.toFixed(1)}ms`
  if (ms < 60000) return `${(ms / 1000).toFixed(2)}s`
  return `${(ms / 60000).toFixed(2)}min`
}

// ============================================================
// 0.1: Schema SQL 语法验证
// ============================================================
async function check01(pgUrl: string): Promise<CheckResult> {
  const start = Date.now()
  const sql = postgres(pgUrl, { max: 1 })
  try {
    // 验证 kline_crypto 表存在且结构正确
    const tables = await sql`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name
    `

    const expectedTables = [
      'kline_crypto', 'kline_a', 'adjust_factor_a', 'stock_info',
      'pytdx_financial', 'pytdx_xdxr', 'pytdx_category',
    ]

    const actualTables = tables.map((t: Record<string, unknown>) => t.table_name as string)
    const missing = expectedTables.filter(t => !actualTables.includes(t))
    const extra = actualTables.filter(t => !expectedTables.includes(t) && !t.startsWith('_hyper'))

    // 验证 hypertable 注册
    const hypertables = await sql`
      SELECT hypertable_name FROM timescaledb_information.hypertables
    `
    const hypertableNames = hypertables.map((h: Record<string, unknown>) => h.hypertable_name as string)
    const expectedHypertables = ['kline_crypto', 'kline_a', 'adjust_factor_a', 'pytdx_financial', 'pytdx_xdxr']
    const missingHypertables = expectedHypertables.filter(t => !hypertableNames.includes(t))

    const allPresent = missing.length === 0 && missingHypertables.length === 0
    return {
      id: '0.1',
      name: 'Schema SQL 语法验证',
      status: allPresent ? 'PASS' : 'FAIL',
      durationMs: Date.now() - start,
      details: {
        expectedTables,
        actualTables,
        missingTables: missing,
        extraTables: extra,
        hypertableNames,
        expectedHypertables,
        missingHypertables,
      },
      error: allPresent ? undefined : `缺失表: ${missing.join(', ')}; 缺失 hypertable: ${missingHypertables.join(', ')}`,
    }
  } catch (err) {
    return {
      id: '0.1',
      name: 'Schema SQL 语法验证',
      status: 'FAIL',
      durationMs: Date.now() - start,
      details: {},
      error: String(err),
    }
  } finally {
    await sql.end().catch(() => {})
  }
}

// ============================================================
// 0.2: BIGINT 范围查询性能对比
// ============================================================
async function check02(dbPath: string, pgUrl: string, rows: number): Promise<CheckResult> {
  const start = Date.now()
  const db = new Database(dbPath)
  const pg = postgres(pgUrl, { max: 1 })
  try {
    // 获取时间范围
    const duckRows = await duckDBQuery(db, 'SELECT MIN(timestamp_start) as min_ts, MAX(timestamp_start) as max_ts FROM kline_crypto')
    const minTs = Number(duckRows[0]?.min_ts || 0)
    const maxTs = Number(duckRows[0]?.max_ts || 0)

    if (minTs === 0 || maxTs === 0) {
      return { id: '0.2', name: 'BIGINT 范围查询性能', status: 'SKIP', durationMs: Date.now() - start, details: {}, error: '无数据' }
    }

    const mid = minTs + (maxTs - minTs) / 2
    const smallStart = maxTs - 3600000

    // 定义查询条件（DuckDB 用字符串拼接，PG 用参数化）
    const queryDefs = [
      { name: '全表扫描', minVal: minTs, maxVal: maxTs },
      { name: '一半范围', minVal: mid, maxVal: maxTs },
      { name: '小范围', minVal: smallStart, maxVal: maxTs },
    ]

    const results: Record<string, { duckMs: number; pgMs: number; ratio: number }> = {}

    for (const q of queryDefs) {
      const duckCondition = `timestamp_start BETWEEN ${q.minVal} AND ${q.maxVal}`

      // DuckDB 查询
      const duckStart = performance.now()
      const duckResult = await duckDBQuery(db, `SELECT count(*) as cnt FROM kline_crypto WHERE ${duckCondition}`)
      const duckMs = performance.now() - duckStart

      // PG 查询（参数化，防 SQL 注入）
      const pgStart = performance.now()
      const pgResult = await pg`SELECT count(*) as cnt FROM kline_crypto WHERE timestamp_start BETWEEN ${q.minVal} AND ${q.maxVal}`
      const pgMs = performance.now() - pgStart

      results[q.name] = {
        duckMs,
        pgMs,
        ratio: pgMs / Math.max(duckMs, 0.1),
      }
    }

    // 判断：PG 不应超过 DuckDB 3 倍
    const maxRatio = Math.max(...Object.values(results).map(r => r.ratio))
    const status = maxRatio <= 3 ? 'PASS' : 'WARN'

    return {
      id: '0.2',
      name: 'BIGINT 范围查询性能',
      status,
      durationMs: Date.now() - start,
      details: {
        dataRows: rows,
        minTimestamp: minTs,
        maxTimestamp: maxTs,
        queries: results,
        maxRatio,
        threshold: 3,
      },
    }
  } catch (err) {
    return { id: '0.2', name: 'BIGINT 范围查询性能', status: 'FAIL', durationMs: Date.now() - start, details: {}, error: String(err) }
  } finally {
    db.close()
    await pg.end().catch(() => {})
  }
}

// ============================================================
// 0.3: DECIMAL vs DOUBLE 聚合精度对比
// ============================================================
async function check03(dbPath: string, pgUrl: string): Promise<CheckResult> {
  const start = Date.now()
  const db = new Database(dbPath)
  const pg = postgres(pgUrl, { max: 1 })
  try {

    const aggregations = [
      { name: 'SUM(volume)', sql: 'SELECT SUM(volume) as val FROM kline_crypto' },
      { name: 'AVG(close)', sql: 'SELECT AVG(close) as val FROM kline_crypto' },
      { name: 'SUM(open_interest)', sql: 'SELECT SUM(open_interest) as val FROM kline_crypto' },
      { name: 'AVG(high)', sql: 'SELECT AVG(high) as val FROM kline_crypto' },
      { name: 'COUNT(*)', sql: 'SELECT COUNT(*) as val FROM kline_crypto' },
    ]

    const results: Record<string, { duckVal: number; pgVal: number; error: number; pass: boolean }> = {}

    for (const agg of aggregations) {
      const duckResult = await duckDBQuery(db, agg.sql)
      const pgResult = await pg.unsafe(agg.sql)

      const duckVal = Number(duckResult[0]?.val ?? 0)
      const pgVal = Number(pgResult[0]?.val ?? 0)
      const err = relativeError(duckVal, pgVal)

      results[agg.name] = {
        duckVal,
        pgVal,
        error: err,
        pass: err <= 0.0001, // ≤ 0.01%
      }
    }

    const allPass = Object.values(results).every(r => r.pass)

    return {
      id: '0.3',
      name: 'DECIMAL vs DOUBLE 聚合精度',
      status: allPass ? 'PASS' : 'FAIL',
      durationMs: Date.now() - start,
      details: {
        aggregations: results,
        threshold: 0.0001,
        thresholdDesc: '0.01%',
      },
    }
  } catch (err) {
    return { id: '0.3', name: 'DECIMAL vs DOUBLE 聚合精度', status: 'FAIL', durationMs: Date.now() - start, details: {}, error: String(err) }
  } finally {
    db.close()
    await pg.end().catch(() => {})
  }
}

// ============================================================
// 0.4: PG 大小写敏感性验证
// ============================================================
async function check04(pgUrl: string): Promise<CheckResult> {
  const start = Date.now()
  const pg = postgres(pgUrl, { max: 1 })
  try {

    // 需要验证的列和引用方式
    const testCases: { name: string; sql: string }[] = [
      { name: '双引号 "interval"', sql: 'SELECT "interval" FROM kline_crypto LIMIT 1' },
      { name: '无引号 data_source', sql: 'SELECT data_source FROM kline_a LIMIT 1' },
      { name: '无引号 instrument_id', sql: 'SELECT instrument_id FROM kline_a LIMIT 1' },
      { name: '无引号 timestamp_start', sql: 'SELECT timestamp_start FROM kline_crypto LIMIT 1' },
      { name: '无引号 date_closed', sql: 'SELECT date_closed FROM kline_a LIMIT 1' },
      { name: '无引号 ex_date', sql: 'SELECT ex_date FROM pytdx_xdxr LIMIT 1' },
      { name: '无引号 report_date', sql: 'SELECT report_date FROM pytdx_financial LIMIT 1' },
      // 验证 PG 默认折叠为小写
      { name: '大写 INTERVAL 无引号', sql: 'SELECT INTERVAL FROM kline_crypto LIMIT 1' },
    ]

    const results: Record<string, { pass: boolean; error?: string }> = {}

    for (const tc of testCases) {
      try {
        await pg.unsafe(tc.sql)
        results[tc.name] = { pass: true }
      } catch (err) {
        results[tc.name] = { pass: false, error: String(err) }
      }
    }

    const allPass = Object.values(results).every(r => r.pass)
    // 第 8 项（大写无引号）预期应该失败（PG 折叠为小写找不到列）
    const expectedFail = !results['大写 INTERVAL 无引号']?.pass
    const structuralPass = Object.entries(results)
      .filter(([name]) => name !== '大写 INTERVAL 无引号')
      .every(([, r]) => r.pass)

    return {
      id: '0.4',
      name: 'PG 大小写敏感性',
      status: structuralPass ? (expectedFail ? 'PASS' : 'WARN') : 'FAIL',
      durationMs: Date.now() - start,
      details: {
        testCases: results,
        expectedLowerCaseFolding: expectedFail,
        note: expectedFail
          ? '✅ PG 正确折叠未引用标识符为小写（INTERVAL → interval 找不到列）'
          : '⚠️ 大写标识符未被折叠，PG 行为异常',
      },
    }
  } catch (err) {
    return { id: '0.4', name: 'PG 大小写敏感性', status: 'FAIL', durationMs: Date.now() - start, details: {}, error: String(err) }
  } finally {
    await pg.end().catch(() => {})
  }
}

// ============================================================
// 0.5: TIMESTAMPTZ 转换开销基准测试
// ============================================================
async function check05(pgUrl: string): Promise<CheckResult> {
  const start = Date.now()
  const pg = postgres(pgUrl, { max: 1 })
  try {

    // 先确认有数据
    const countResult = await pg`SELECT count(*) as cnt FROM kline_crypto`
    const rowCount = Number(countResult[0]?.cnt || 0)

    if (rowCount === 0) {
      return { id: '0.5', name: 'TIMESTAMPTZ 转换开销', status: 'SKIP', durationMs: Date.now() - start, details: {}, error: '无数据' }
    }

    // 基准 1：无转换 COUNT
    const baseStart = performance.now()
    await pg`SELECT count(*) FROM kline_crypto`
    const baseMs = performance.now() - baseStart

    // 基准 2：带 to_timestamp 转换
    const convStart = performance.now()
    await pg`SELECT count(*) FROM kline_crypto WHERE to_timestamp(timestamp_start::double precision / 1000) > now() - INTERVAL '1 year'`
    const convMs = performance.now() - convStart

    // 基准 3：直接用 BIGINT（无转换）
    const bigintStart = performance.now()
    await pg`SELECT count(*) FROM kline_crypto WHERE timestamp_start > extract(epoch from now() - INTERVAL '1 year')::bigint * 1000`
    const bigintMs = performance.now() - bigintStart

    const overhead = convMs - baseMs
    const overheadVsBigint = convMs - bigintMs

    return {
      id: '0.5',
      name: 'TIMESTAMPTZ 转换开销',
      status: overhead < 1000 ? 'PASS' : 'WARN',
      durationMs: Date.now() - start,
      details: {
        rowCount,
        baseMs: `${baseMs.toFixed(2)}ms (raw COUNT)`,
        conversionMs: `${convMs.toFixed(2)}ms (with to_timestamp)`,
        bigintDirectMs: `${bigintMs.toFixed(2)}ms (BIGINT direct)`,
        overheadMs: `${overhead.toFixed(2)}ms`,
        overheadVsBigintMs: `${overheadVsBigint.toFixed(2)}ms`,
        recommendation: overheadVsBigint > 50
          ? '⚠️ 转换开销显著，建议查询时使用 BIGINT 直比较，仅在输出层用 to_timestamp'
          : '✅ 转换开销可接受',
      },
    }
  } catch (err) {
    return { id: '0.5', name: 'TIMESTAMPTZ 转换开销', status: 'FAIL', durationMs: Date.now() - start, details: {}, error: String(err) }
  } finally {
    await pg.end().catch(() => {})
  }
}

// ============================================================
// 0.6: DuckDB kline_a OHLC 存储类型确认
// ============================================================
async function check06(dbPath: string): Promise<CheckResult> {
  const start = Date.now()
  const db = new Database(dbPath)
  try {

    // 查询 kline_a 的列类型信息
    const columns = await duckDBQuery(db, `
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_name = 'kline_a'
      ORDER BY ordinal_position
    `)

    const ohlcColumns = ['open', 'high', 'low', 'close']
    const ohlcInfo = columns.filter((c: Record<string, unknown>) =>
      ohlcColumns.includes(String(c.column_name))
    )

    const allColumns = columns.map((c: Record<string, unknown>) => ({
      name: String(c.column_name),
      type: String(c.data_type),
    }))

    // 检查类型
    const ohlcTypes = ohlcInfo.map((c: Record<string, unknown>) => String(c.data_type))
    const allDecimal = ohlcTypes.every(t => t.includes('DECIMAL') || t.includes('NUMERIC'))
    const hasDouble = ohlcTypes.some(t => t === 'DOUBLE' || t === 'FLOAT8')

    return {
      id: '0.6',
      name: 'DuckDB kline_a OHLC 类型确认',
      status: 'PASS',
      durationMs: Date.now() - start,
      details: {
        ohlcColumns: ohlcInfo.map((c: Record<string, unknown>) => ({
          column: String(c.column_name),
          duckDBType: String(c.data_type),
        })),
        allColumns,
        allDecimal,
        hasDouble,
        pgType: 'DECIMAL(20,4)',
        note: allDecimal
          ? '✅ kline_a OHLC 在 DuckDB 中已是 DECIMAL 类型，PG DECIMAL(20,4) 无精度差异风险'
          : hasDouble
            ? '⚠️ kline_a OHLC 在 DuckDB 中是 DOUBLE 类型，迁移到 PG DECIMAL(20,4) 需注意精度处理'
            : '⚠️ 无法确定 DuckDB 中 OHLC 列类型',
      },
    }
  } catch (err) {
    return { id: '0.6', name: 'DuckDB kline_a OHLC 类型确认', status: 'FAIL', durationMs: Date.now() - start, details: {}, error: String(err) }
  } finally {
    db.close()
  }
}

// ============================================================
// 报告生成
// ============================================================
function generateReport(results: CheckResult[]): VerificationReport {
  return {
    generatedAt: new Date().toISOString(),
    summary: {
      total: results.length,
      pass: results.filter(r => r.status === 'PASS').length,
      fail: results.filter(r => r.status === 'FAIL').length,
      skip: results.filter(r => r.status === 'SKIP').length,
      warn: results.filter(r => r.status === 'WARN').length,
      totalDurationMs: results.reduce((sum, r) => sum + r.durationMs, 0),
    },
    checks: results,
  }
}

function writeMarkdownReport(report: VerificationReport): string {
  const lines: string[] = []

  lines.push('# Phase 0 验证报告')
  lines.push('')
  lines.push(`> 生成时间: ${report.generatedAt}`)
  lines.push('')

  lines.push('## 摘要')
  lines.push('')
  lines.push(`| 指标 | 值 |`)
  lines.push(`|------|----|`)
  lines.push(`| 总检查数 | ${report.summary.total} |`)
  lines.push(`| ✅ PASS | ${report.summary.pass} |`)
  lines.push(`| ❌ FAIL | ${report.summary.fail} |`)
  lines.push(`| ⚠️ WARN | ${report.summary.warn} |`)
  lines.push(`| ⏭️ SKIP | ${report.summary.skip} |`)
  lines.push(`| 总耗时 | ${formatMs(report.summary.totalDurationMs)} |`)
  lines.push('')

  // 通过标准
  const passCriteria = report.summary.fail === 0
  lines.push(`### 通过标准: ${passCriteria ? '✅ 全部通过' : '❌ 存在失败'}`)
  lines.push('')
  lines.push('- 所有查询结果在 DuckDB 和 PG 之间的数值误差 ≤ 0.01%')
  lines.push('- 查询性能差异 ≤ 3x')
  lines.push('- Schema 迁移 SQL 无语法错误')
  lines.push('')

  lines.push('## 详细结果')
  lines.push('')

  for (const check of report.checks) {
    const emoji = check.status === 'PASS' ? '✅' : check.status === 'WARN' ? '⚠️' : check.status === 'SKIP' ? '⏭️' : '❌'
    lines.push(`### ${emoji} ${check.id}: ${check.name}`)
    lines.push('')
    lines.push(`- **状态**: ${check.status}`)
    lines.push(`- **耗时**: ${formatMs(check.durationMs)}`)

    if (check.error) {
      lines.push(`- **错误**: \`${check.error}\``)
    }

    // 根据检查 ID 格式化详细数据
    const d = check.details
    switch (check.id) {
      case '0.2': {
        const queries = d.queries as Record<string, { duckMs: number; pgMs: number; ratio: number }> | undefined
        if (queries) {
          lines.push('')
          lines.push('| 查询 | DuckDB | PG | 倍数 |')
          lines.push('|------|--------|----|------|')
          for (const [name, q] of Object.entries(queries)) {
            lines.push(`| ${name} | ${q.duckMs.toFixed(1)}ms | ${q.pgMs.toFixed(1)}ms | ${q.ratio.toFixed(2)}x |`)
          }
          lines.push(`| **最大倍数** | | | **${(d.maxRatio as number).toFixed(2)}x** |`)
        }
        break
      }
      case '0.3': {
        const aggs = d.aggregations as Record<string, { duckVal: number; pgVal: number; error: number; pass: boolean }> | undefined
        if (aggs) {
          lines.push('')
          lines.push('| 聚合 | DuckDB | PG | 相对误差 | 通过 |')
          lines.push('|------|--------|----|----------|------|')
          for (const [name, a] of Object.entries(aggs)) {
            const passMark = a.pass ? '✅' : '❌'
            lines.push(`| ${name} | ${a.duckVal.toExponential(6)} | ${a.pgVal.toExponential(6)} | ${(a.error * 100).toFixed(6)}% | ${passMark} |`)
          }
        }
        break
      }
      case '0.5': {
        if (d.recommendation) {
          lines.push(`- **建议**: ${d.recommendation}`)
        }
        break
      }
      case '0.6': {
        if (d.note) {
          lines.push(`- **结论**: ${d.note}`)
        }
        break
      }
    }

    lines.push('')
  }

  return lines.join('\n')
}

// ============================================================
// 主入口
// ============================================================
async function main(): Promise<void> {
  const config = parseArgs()
  const dbPath = process.env.DUCKDB_PATH || path.resolve(process.cwd(), 'data', 'kline.db')
  const pgUrl = process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/trading_agents'

  console.log('Phase 0 验证脚本')
  console.log(`  DuckDB: ${dbPath}`)
  console.log(`  PG:     ${pgUrl.replace(/\/\/.*@/, '//***@')}`)
  console.log(`  数据行数: ${config.rows}\n`)

  // 定义所有检查
  const allChecks: Array<{ id: string; fn: () => Promise<CheckResult> }> = [
    { id: '0.1', fn: () => check01(pgUrl) },
    { id: '0.2', fn: () => check02(dbPath, pgUrl, config.rows) },
    { id: '0.3', fn: () => check03(dbPath, pgUrl) },
    { id: '0.4', fn: () => check04(pgUrl) },
    { id: '0.5', fn: () => check05(pgUrl) },
    { id: '0.6', fn: () => check06(dbPath) },
  ]

  // 过滤（如果指定了 --task）
  const taskSet = config.tasks
  const checks = taskSet
    ? allChecks.filter(c => taskSet.includes(parseFloat(c.id)))
    : allChecks

  const results: CheckResult[] = []

  for (const check of checks) {
    console.log(`\n运行 ${check.id}...`)
    const result = await check.fn()
    results.push(result)

    const emoji = result.status === 'PASS' ? '✅' : result.status === 'WARN' ? '⚠️' : result.status === 'SKIP' ? '⏭️' : '❌'
    console.log(`  ${emoji} ${result.status} (${formatMs(result.durationMs)})`)

    if (result.error) {
      console.log(`  错误: ${result.error}`)
    }
  }

  // 生成报告
  const report = generateReport(results)
  const mdReport = writeMarkdownReport(report)

  // 写入文件
  const mdPath = 'phase0-report.md'
  const jsonPath = 'phase0-report.json'

  fs.writeFileSync(mdPath, mdReport)
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2))

  console.log(`\n报告已生成:`)
  console.log(`  Markdown: ${mdPath}`)
  console.log(`  JSON:     ${jsonPath}`)

  // 输出摘要
  console.log(`\n========================================`)
  console.log(`  摘要: ${report.summary.pass} PASS / ${report.summary.fail} FAIL / ${report.summary.warn} WARN / ${report.summary.skip} SKIP`)
  console.log(`  总耗时: ${formatMs(report.summary.totalDurationMs)}`)

  if (report.summary.fail === 0 && report.summary.warn === 0) {
    console.log(`  ✅ 全部通过！可进入 Phase 1`)
  } else if (report.summary.fail === 0) {
    console.log(`  ⚠️ 存在警告，建议处理后再进入 Phase 1`)
  } else {
    console.log(`  ❌ 存在失败，必须先修复再进入 Phase 1`)
  }
  console.log(`========================================`)

  process.exit(report.summary.fail > 0 ? 1 : 0)
}

main().catch(err => {
  console.error('Fatal:', String(err))
  process.exit(1)
})
