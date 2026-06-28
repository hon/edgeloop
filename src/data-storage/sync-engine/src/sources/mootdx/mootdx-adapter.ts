import { execa } from 'execa'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { SyncSource, ARawRow } from '../../source/base'
import type { SymbolFilter } from '../../config'
import {
  PytdxConnectionError,
  PytdxTimeoutError,
  PytdxProcessError,
} from '../pytdx/types'
import { pytdxKlinesToRows, parseNDJSON } from '../pytdx/mappers'

const __dirname = dirname(fileURLToPath(import.meta.url))
const FETCHER_PATH = resolve(__dirname, 'mootdx-fetcher.py')

/** Python 可执行文件名，可通过 PYTHON_BIN 环境变量覆盖 */
const PYTHON_BIN = process.env.PYTHON_BIN || 'python3'

/** 默认子进程超时（毫秒）— K 线获取 */
const DEFAULT_TIMEOUT_MS = 60_000

/** 获取证券列表的超时（毫秒） */
const SECURITIES_TIMEOUT_MS = 300_000

/**
 * 判断错误是否为 execa 超时错误。
 *
 * @param err - 捕获的错误对象
 * @returns 是否为 execa 超时错误
 */
function isExecaTimeoutError(err: unknown): err is { isCanceled?: boolean; timedOut?: boolean } {
  return typeof err === 'object' && err !== null && ('isCanceled' in err || 'timedOut' in err)
}

/**
 * mootdx（A 股）同步数据源适配器。
 *
 * 实现 {@link SyncSource} 接口，通过 Python 子进程间接调用 mootdx 获取 A 股数据。
 * 通信协议：命令行参数 → Python 进程 → stdout NDJSON → TypeScript 解析。
 * 复用 pytdx 的 types.ts（错误层级）和 mappers.ts（NDJSON 解析），仅覆写 dataSource。
 *
 * @example
 * ```ts
 * const adapter = new MootdxAdapter({ maxRetries: 3 })
 * await adapter.connect({})
 * const symbols = await adapter.fetchSymbols()
 * const rows = await adapter.fetchKlines('600519', '1D', from, to)
 * ```
 *
 * @see {@link ../../../../../../../openspec/specs/data-storage--sync-engine--pytdx-source/spec.md | pytdx 数据源规范}
 */
export class MootdxAdapter implements SyncSource {
  /** 交易所标识 */
  readonly exchange = 'MOOTDX'
  /** 数据类型，路由到 A 股 PG 表 */
  readonly kind = 'a-stock' as const

  private maxRetries: number
  private symbolFilter?: SymbolFilter
  /** 标的代码 → 中文名称映射 */
  private symbolNames = new Map<string, string>()

  /**
   * @param config - 适配器配置
   * @param config.maxRetries - 失败后最大重试次数（默认 3）
   * @param config.symbolFilter - 标的过滤规则（可选）
   */
  constructor(config: { maxRetries?: number; symbolFilter?: SymbolFilter } = {}) {
    this.maxRetries = config.maxRetries ?? 3
    this.symbolFilter = config.symbolFilter
  }

  /** 无需额外连接操作（Python 子进程无状态） */
  async connect(_config: Record<string, unknown>): Promise<void> {
    // Python 子进程无状态，无需持久连接
  }

  /**
   * 获取标的的中文名称。
   *
   * @param symbol - 六位证券代码
   * @returns 中文名称，未找到时返回 undefined
   */
  getSymbolName(symbol: string): string | undefined {
    return this.symbolNames.get(symbol)
  }

  /**
   * 对证券标的应用过滤规则。
   *
   * @param sec - 证券信息
   * @param exchange - 交易所标识
   * @returns 是否通过过滤
   */
  private passFilter(sec: { code: string; name: string }, exchange?: string): boolean {
    if (!this.symbolFilter) return true
    const { codePrefixes, excludeNamePatterns } = this.symbolFilter
    if (codePrefixes && codePrefixes.length > 0) {
      const match = codePrefixes.some(p => sec.code.startsWith(p))
      if (!match) return false
    }
    if (excludeNamePatterns && excludeNamePatterns.length > 0) {
      const matched = excludeNamePatterns.some(p => sec.name.includes(p))
      if (matched) return false
    }
    if (exchange === 'SH') {
      if (!sec.code.startsWith('6')) return false
    }
    if (exchange === 'SZ') {
      if (sec.code.startsWith('399') || sec.code.startsWith('395')) return false
    }
    return true
  }

  /**
   * 获取上海和深圳交易所的全部 A 股标的列表。
   *
   * @returns 证券代码列表
   */
  async fetchSymbols(): Promise<string[]> {
    const codeSet = new Set<string>()
    let total = 0
    let passed = 0

    for (const exchange of ['SH', 'SZ'] as const) {
      const result = await this.execPython(
        ['securities', '--exchange', exchange],
        `获取 ${exchange} 证券列表`,
        SECURITIES_TIMEOUT_MS,
      )
      const lines = result.stdout.trim().split('\n').filter(l => l.trim())
      for (const line of lines) {
        try {
          const sec = JSON.parse(line) as { code: string; name: string }
          if (sec.code && this.passFilter(sec, exchange)) {
            codeSet.add(sec.code)
            this.symbolNames.set(sec.code, sec.name)
            passed++
          }
          total++
        } catch {
          console.warn('[MOOTDX] 跳过无法解析的证券行:', line.slice(0, 80))
        }
      }
    }

    if (total > 0) {
      const uniq = codeSet.size
      const skipped = total - passed
      console.log(`[MOOTDX] 过滤: ${total} → ${passed} 个标的（跳过 ${skipped} 个），去重后 ${uniq} 个`)
    }

    return Array.from(codeSet)
  }

  /**
   * 项目周期格式 → mootdx 周期名映射。
   * 此映射传给 Python CLI，CLI 内部通过数字码（而非字符串）调用 mootdx API，
   * 因为实测 mootdx 的字符串 frequency（'1d' 等）不可靠（会被映射为分钟线）。
   */
  private static PROJECT_TO_MOOTDX_PERIOD: Record<string, string> = {
    '1m': '1m',
    '5m': '5m',
    '15m': '15m',
    '30m': '30m',
    '60m': '60m',
    '1h': '60m',
    '1D': '1d',
    '1W': '1w',
    '1M': '1M',
  }

  /**
   * 将项目周期字符串转为 mootdx 可识别的 period 参数。
   *
   * @param interval - 项目周期格式
   * @returns mootdx 周期名
   * @throws 未知周期时抛出错误
   */
  private toMootdxPeriod(interval: string): string {
    const period = MootdxAdapter.PROJECT_TO_MOOTDX_PERIOD[interval]
    if (!period) {
      throw new Error(`不支持的周期: ${interval}`)
    }
    return period
  }

  /**
   * 拉取指定标的、周期、时间范围的 K 线数据。
   *
   * @param symbol - 证券代码
   * @param interval - K 线周期
   * @param _from - 起始时间戳（Unix ms）
   * @param _to - 结束时间戳（Unix ms）
   * @returns ARawRow 数组（dataSource='MOOTDX'）
   * @throws {Error} 周期格式不支持时抛出
   * @throws {PytdxConnectionError} 通达信连接失败时抛出
   * @throws {PytdxTimeoutError} 子进程超时时抛出
   * @throws {PytdxProcessError} 子进程非零退出时抛出
   */
  async fetchKlines(
    symbol: string,
    interval: string,
    _from: number,
    _to: number,
  ): Promise<ARawRow[]> {
    const period = this.toMootdxPeriod(interval)
    // 日线 5000 根 ≈ 20 年，小时线 4000 根 ≈ 半年
    const count = interval === '1D' ? 5000 : 4000

    const result = await this.execPython(
      ['kline', '--code', symbol, '--period', period, '--count', String(count)],
      `获取 ${symbol} ${period} K线`,
    )

    const records = parseNDJSON(result.stdout.trim())
    // 复用 pytdx 的 mapper，但覆写 dataSource 为 'MOOTDX'
    const rows = pytdxKlinesToRows(records, interval)
      .map(r => ({ ...r, dataSource: 'MOOTDX' }))

    return rows.filter(r => r.timestampStart >= _from && r.timestampStart < _to)
  }

  /**
   * 执行 Python 子进程，支持自动重试。
   *
   * @param args - 命令行参数（不含脚本路径）
   * @param label - 用于错误消息的任务描述
   * @param timeoutMs - 超时毫秒数
   * @returns execa 执行结果
   */
  private async execPython(
    args: string[],
    label: string,
    timeoutMs: number = DEFAULT_TIMEOUT_MS,
  ): Promise<{ stdout: string; stderr: string }> {
    let lastError: Error | undefined

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const result = await execa(PYTHON_BIN, [FETCHER_PATH, ...args], {
          timeout: timeoutMs,
          reject: false,
        })

        if (result.timedOut || result.isCanceled) {
          throw new PytdxTimeoutError(`mootdx ${label}: 子进程超时 (${timeoutMs}ms)`)
        }

        if (result.signal || result.exitCode === undefined) {
          const sig = result.signal ?? 'UNKNOWN'
          throw new PytdxProcessError(
            `mootdx ${label}: 被信号 ${sig} 终止`,
            result.exitCode ?? 1,
            result.stderr,
          )
        }

        if (result.exitCode !== 0) {
          const msg = result.stderr || result.stdout || '未知错误'
          if (msg.includes('连接失败') || msg.includes('Connection')) {
            throw new PytdxConnectionError(`mootdx ${label}: ${msg.trim()}`)
          }
          throw new PytdxProcessError(
            `mootdx ${label} (exit ${result.exitCode}): ${msg.trim()}`,
            result.exitCode ?? 1,
            result.stderr,
          )
        }

        return { stdout: result.stdout, stderr: result.stderr }
      } catch (err) {
        lastError = err as Error
        if (err instanceof PytdxConnectionError || err instanceof PytdxTimeoutError) {
          if (attempt < this.maxRetries) {
            const delay = Math.min(1000 * Math.pow(2, attempt), 30000)
            await new Promise(r => setTimeout(r, delay))
            continue
          }
        }
        if (isExecaTimeoutError(err)) {
          throw new PytdxTimeoutError(`mootdx ${label}: 子进程超时 (${timeoutMs}ms)`)
        }
        throw err
      }
    }

    throw lastError!
  }
}
