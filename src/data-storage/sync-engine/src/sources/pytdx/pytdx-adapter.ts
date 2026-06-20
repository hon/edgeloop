import { execa } from 'execa'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { SyncSource, ARawRow } from '../../source/base'
import type { SymbolFilter } from '../../config'
import {
  PytdxConnectionError,
  PytdxTimeoutError,
  PytdxProcessError,
} from './types'
import { pytdxKlinesToRows, parseNDJSON } from './mappers'

const __dirname = dirname(fileURLToPath(import.meta.url))
const FETCHER_PATH = resolve(__dirname, 'fetcher.py')

/** Python 可执行文件名，可通过 PYTHON_BIN 环境变量覆盖（如 python、python3.11） */
const PYTHON_BIN = process.env.PYTHON_BIN || 'python3'

/** 默认子进程超时（毫秒）— K 线获取 */
const DEFAULT_TIMEOUT_MS = 60_000

/** 获取证券列表的超时（毫秒）— 需要连接 + 多页拉取，耗时较长 */
const SECURITIES_TIMEOUT_MS = 300_000

/**
 * 判断错误是否为 execa 超时错误。
 * execa 在 reject=false 模式下不抛 ExecaError，但 timeout + kill 会抛带 isCanceled/timedOut 属性的错误。
 *
 * @param err - 捕获的错误对象
 * @returns 是否为 execa 超时错误
 */
function isExecaTimeoutError(err: unknown): err is { isCanceled?: boolean; timedOut?: boolean } {
  return typeof err === 'object' && err !== null && ('isCanceled' in err || 'timedOut' in err)
}

/**
 * pytdx（A 股）同步数据源适配器。
 *
 * 实现 {@link SyncSource} 接口，通过 Python 子进程间接调用 pytdx 获取 A 股数据。
 * 通信协议：命令行参数 → Python 进程 → stdout NDJSON → TypeScript parseNdjSON()。
 *
 * @example
 * ```ts
 * const adapter = new PytdxAdapter({ maxRetries: 3 })
 * await adapter.connect({})
 * const symbols = await adapter.fetchSymbols()
 * const rows = await adapter.fetchKlines('600519', '1D', from, to)
 * ```
 *
 * @see {@link ../../../../../../../openspec/specs/data-storage--sync-engine--pytdx-source/spec.md | pytdx 数据源规范}
 */
export class PytdxAdapter implements SyncSource {
  /** 交易所标识 */
  readonly exchange = 'PYTDX'
  /** 数据类型，路由到 A 股 DuckDB 表 */
  readonly kind = 'a-stock' as const

  private maxRetries: number
  private symbolFilter?: SymbolFilter
  /** 标的代码 → 中文名称映射（从 fetchSymbols 执行时收集） */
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
   * 名称在 {@link fetchSymbols} 执行时从 Python 子进程获取并缓存。
   *
   * @param symbol - 六位证券代码
   * @returns 中文名称（如"平安银行"），未找到时返回 undefined
   */
  getSymbolName(symbol: string): string | undefined {
    return this.symbolNames.get(symbol)
  }

  /**
   * 对证券标的应用过滤规则。
   * 无规则时不过滤（返回 true）。
   *
   * 注意：不同交易所代码前缀含义不同。
   * 例如 SH 的 000xxx 是指数而非股票，SZ 的 000xxx 是股票。
   *
   * @param sec - 证券信息（code + name）
   * @param exchange - 交易所标识（'SH' 或 'SZ'），用于交易所特化过滤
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
    // 交易所特化过滤
    if (exchange === 'SH') {
      // SH 只有 6xxxxx 系列是真正的股票
      // （000xxx=指数, 01xxxxx=债券, 360xxx=优先股, 38xxxx=权证）
      if (!sec.code.startsWith('6')) return false
    }
    if (exchange === 'SZ') {
      // SZ 399xxx/395xxx 是指数，非可交易股票
      if (sec.code.startsWith('399') || sec.code.startsWith('395')) return false
    }
    return true
  }

  /**
   * 获取上海和深圳交易所的全部 A 股标的列表，支持通过 symbolFilter 过滤。
   *
   * 按交易所分别过滤，因为 000xxx 在 SH 是指数、在 SZ 是股票。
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
          console.warn('[PYTDX] 跳过无法解析的证券行:', line.slice(0, 80))
        }
      }
    }

    if (total > 0) {
      const uniq = codeSet.size
      const skipped = total - passed
      console.log(`[PYTDX] 过滤: ${total} → ${passed} 个标的（跳过 ${skipped} 个），去重后 ${uniq} 个`)
    }

    return Array.from(codeSet)
  }

  /**
   * 项目周期格式 → pytdx 周期名映射。
   * 项目规范（AGENTS.md）：
   *   - 日线以上大写: '1D', '1W', '1M'
   *   - 日线以下小写: '1m', '5m', '15m', '30m', '60m', '1h'
   * pytdx（Python fetcher.py）期望小写的 '1d', '1w' 以及特殊 '60m'/'1h'。
   */
  private static PROJECT_TO_PYTDX_PERIOD: Record<string, string> = {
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
   * 将项目周期字符串转为 pytdx 可识别的 period 参数。
   *
   * @param interval - 项目周期格式（如 '1D', '1h', '5m'）
   * @returns pytdx 周期名（如 '1d', '60m'）
   * @throws 未知周期时抛出错误
   */
  private toPytdxPeriod(interval: string): string {
    const period = PytdxAdapter.PROJECT_TO_PYTDX_PERIOD[interval]
    if (!period) {
      throw new Error(`不支持的周期: ${interval}`)
    }
    return period
  }

  /**
   * 拉取指定标的、周期、时间范围的 K 线数据。
   *
   * pytdx 不支持按时间范围查询，会获取最近 N 根 K 线后再按 _from/_to 过滤。
   * SyncManager 的分页循环通过 oldestInBatch 缩小 _to 上界自然终止。
   *
   * @param symbol - 证券代码（如 '600519'）
   * @param interval - K 线周期
   * @param _from - 起始时间戳（Unix ms）
   * @param _to - 结束时间戳（Unix ms）
   * @returns ARawRow 数组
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
    // 将项目周期格式映射为 pytdx 可识别的周期名
    const period = this.toPytdxPeriod(interval)
    // 日线 5000 根 ≈ 20 年，小时线 4000 根 ≈ 半年
    // fetcher.py 内部自动分页（每页 800 条），单次请求无上限
    const count = interval === '1D' ? 5000 : 4000

    const result = await this.execPython(
      ['kline', '--code', symbol, '--period', period, '--count', String(count)],
      `获取 ${symbol} ${period} K线`,
    )

    const records = parseNDJSON(result.stdout.trim())
    const rows = pytdxKlinesToRows(records, interval)

    // pytdx 不支持时间范围查询，返回所有数据后由 SyncManager 的 while 分页循环
    // 缩小 to 上界。按 (_from, _to) 过滤确保多次调用不会返回重复数据。
    // 当 to 上界已早于所有行时返回空，循环自然终止。
    return rows.filter(r => r.timestampStart >= _from && r.timestampStart < _to)
  }

  /**
   * 执行 Python 子进程，支持自动重试。
   *
   * 连接错误和超时错误会自动重试（指数退避），其他错误立即抛出。
   *
   * @param args - 命令行参数（不含脚本路径）
   * @param label - 用于错误消息的任务描述
   * @returns execa 执行结果
   * @throws PytdxConnectionError 连接通达信服务器失败
   * @throws PytdxTimeoutError 子进程超时
   * @throws PytdxProcessError 子进程非零退出
   */
  /**
   * 检测可用的 SOCKS5 代理地址。
   * 优先使用 SOCKS_PROXY 环境变量。
   *
   * @returns SOCKS5 代理地址（如 "127.0.0.1:50890"），无可用代理时返回 undefined
   */
  private static detectSocksProxy(): string | undefined {
    // 环境变量显式配置优先
    if (process.env.SOCKS_PROXY) return process.env.SOCKS_PROXY
    return undefined
  }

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
          env: {
            ...process.env,
            // 传递 SOCKS5 代理给 Python 子进程（fetcher.py 自动读取）
            SOCKS_PROXY: PytdxAdapter.detectSocksProxy() || '',
          },
        })

        // 优先检查超时 — execa 在 reject=false 模式下超时不抛异常，
        // 而是返回带 timedOut/isCanceled 标记的结果对象。
        // 此时 exitCode 可能为 undefined，需要先于 exitCode 检查处理。
        if (result.timedOut || result.isCanceled) {
          throw new PytdxTimeoutError(`pytdx ${label}: 子进程超时 (${timeoutMs}ms)`)
        }

        // 其次检查进程是否被信号杀死（exitCode 为 undefined 但未被 timedOut 覆盖的情况）
        if (result.signal || result.exitCode === undefined) {
          const sig = result.signal ?? 'UNKNOWN'
          throw new PytdxProcessError(
            `pytdx ${label}: 被信号 ${sig} 终止`,
            result.exitCode ?? 1,
            result.stderr,
          )
        }

        if (result.exitCode !== 0) {
          const msg = result.stderr || result.stdout || '未知错误'
          // 判断是否为连接类错误（可重试）
          if (msg.includes('连接失败') || msg.includes('Connection')) {
            throw new PytdxConnectionError(`pytdx ${label}: ${msg.trim()}`)
          }
          throw new PytdxProcessError(
            `pytdx ${label} (exit ${result.exitCode}): ${msg.trim()}`,
            result.exitCode ?? 1,
            result.stderr,
          )
        }

        return { stdout: result.stdout, stderr: result.stderr }
      } catch (err) {
        lastError = err as Error
        // 连接错误和超时错误 → 可重试
        if (err instanceof PytdxConnectionError || err instanceof PytdxTimeoutError) {
          if (attempt < this.maxRetries) {
            const delay = Math.min(1000 * Math.pow(2, attempt), 30000)
            await new Promise(r => setTimeout(r, delay))
            continue
          }
        }
        // 被 execa kill (超时) → 包装为 PytdxTimeoutError
        if (isExecaTimeoutError(err)) {
          throw new PytdxTimeoutError(`pytdx ${label}: 子进程超时 (${timeoutMs}ms)`)
        }
        throw err
      }
    }

    throw lastError!
  }
}
