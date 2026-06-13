import type { ARawRow } from '../../source/base'
import { PytdxDataError } from './types'
import type { PytdxKlineRecord } from './types'

/**
 * 解析 Python 子进程 stdout 中的 NDJSON 行，返回解析后的记录数组。
 *
 * 跳过空行，对无法解析为 JSON 的行抛出 {@link PytdxDataError}。
 *
 * @param stdout - 子进程 stdout 字符串
 * @returns 解析后的 K 线记录数组
 * @throws PytdxDataError 当某行无法解析为有效 JSON 时
 */
export function parseNDJSON(stdout: string): PytdxKlineRecord[] {
  const records: PytdxKlineRecord[] = []
  const lines = stdout.trim().split('\n')

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    try {
      records.push(JSON.parse(trimmed) as PytdxKlineRecord)
    } catch {
      throw new PytdxDataError(
        `无法解析 NDJSON 行: ${trimmed.slice(0, 500)}`
      )
    }
  }

  return records
}

/**
 * 将 pytdx K 线记录数组映射为 {@link ARawRow} 数组。
 *
 * @param records - pytdx 原始 K 线记录
 * @param interval - 原始请求的 K 线周期
 * @returns ARawRow 数组（dataSource 固定为 'PYTDX'）
 */
export function pytdxKlinesToRows(
  records: PytdxKlineRecord[],
  interval: string,
): ARawRow[] {
  return records.map(r => ({
    timestampStart: r.datetime
      ? new Date(r.datetime.replace(' ', 'T') + (r.datetime.includes('T') ? '' : 'T00:00:00')).getTime()
      : 0,
    dateClosed: (r.datetime || '').slice(0, 10),
    open: r.open,
    high: r.high,
    low: r.low,
    close: r.close,
    volume: r.vol,
    amount: r.amount,
    adjustFlag: 'none',
    changeRatio: null,
    turnoverRate: null,
    tradeDays: null,
    dataSource: 'PYTDX',
  }))
}
