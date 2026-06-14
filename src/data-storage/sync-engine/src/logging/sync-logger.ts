import { appendFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * 同步日志写入器。
 *
 * 将同步过程的进度、完成、错误信息写入日志文件，
 * 文件命名格式: `sync-{exchange}-{date}-{time}-{mode}.log`
 */
export class SyncLogger {
  private readonly stream: { write(msg: string): void }

  /**
   * @param logDir - 日志文件存储目录
   * @param exchange - 数据源名称
   * @param mode - 同步模式标识（full / auto / inc）
   */
  constructor(
    logDir: string,
    exchange: string,
    mode: string,
  ) {
    // 确保日志目录存在
    if (!existsSync(logDir)) {
      mkdirSync(logDir, { recursive: true })
    }

    const now = new Date()
    const dateStr = now.toISOString().slice(0, 10) // YYYY-MM-DD
    const timeStr = now.toISOString().slice(11, 19).replace(/:/g, '') // HHMMSS
    const filename = `sync-${exchange}-${dateStr}-${timeStr}-${mode}.log`
    const filePath = join(logDir, filename)

    // 写入首行时间戳
    appendFileSync(filePath, `[${now.toISOString()}] 同步开始 — 数据源: ${exchange}, 模式: ${mode}\n`, 'utf-8')

    this.stream = {
      write(msg: string) {
        appendFileSync(filePath, msg, 'utf-8')
      },
    }
  }

  /**
   * 记录进度信息。
   *
   * @param message - 进度描述
   */
  log(message: string): void {
    const ts = new Date().toISOString()
    this.stream.write(`[${ts}] ${message}\n`)
  }

  /**
   * 记录进度百分比。
   *
   * @param current - 当前进度
   * @param total - 总数
   * @param extra - 额外描述（如已插入行数）
   */
  progress(current: number, total: number, extra?: string): void {
    const pct = total > 0 ? ((current / total) * 100).toFixed(1) : '0.0'
    const extraStr = extra ? ` | ${extra}` : ''
    this.log(`进度: ${current}/${total} (${pct}%)${extraStr}`)
  }

  /**
   * 记录同步完成。
   *
   * @param rowsInserted - 本次插入的行数
   */
  complete(rowsInserted: number): void {
    const ts = new Date().toISOString()
    this.stream.write(`[${ts}] 同步完成: 插入 ${rowsInserted} 行\n`)
  }

  /**
   * 记录错误。
   *
   * @param symbol - 标的 ID
   * @param interval - K 线周期
   * @param error - 错误信息
   */
  error(symbol: string, interval: string, error: string): void {
    const ts = new Date().toISOString()
    this.stream.write(`[${ts}] [错误] ${symbol} ${interval}: ${error}\n`)
  }
}
