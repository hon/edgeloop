import type { Interval } from '@hon/trading-agents-types'
import type { CryptoRawRow } from '../../source/base'
import type { OkxCandleRow } from './types'

/**
 * 解析统一格式的交易对符号为 OKX 产品 ID。
 *
 * 输入格式：`OKX:INST_ID`，如 `OKX:BTC-USDT`。
 *
 * @param symbol - 统一格式交易对字符串
 * @returns OKX 产品 ID
 * @throws 格式不正确时抛出错误
 */
export function parseSymbol(symbol: string): string {
  const parts = symbol.split(':')
  if (parts.length !== 2 || parts[0] !== 'OKX' || !parts[1]) {
    throw new Error('无效的 OKX 符号格式，期望 OKX:INST_ID')
  }
  return parts[1]
}

/**
 * 将统一 Interval 格式转为 OKX API 的 bar 参数格式。
 *
 * 转换规则：小写单位转为大写，如 `'1h'` → `'1H'`, `'1d'` → `'1D'`。
 * `'1m'` 保持不变（分钟单位 OKX 使用 `'1m'`）。
 *
 * @param interval - 统一 Interval
 * @returns OKX bar 格式字符串
 */
export function intervalToOkxBar(interval: Interval): string {
  return interval.replace(/([hdw])$/, (_, c: string) => c.toUpperCase())
}

/**
 * 将单条 OKX 原始 K 线行数据转换为 CryptoRawRow。
 *
 * @param row - OKX 原始 K 线行（字符串数组或命名元组）
 * @param interval - K 线周期
 * @returns CryptoRawRow
 */
export function okxCandleRowToRow(row: OkxCandleRow | string[], interval: string): CryptoRawRow {
  return {
    timestampStart: Number.parseInt(typeof row[0] === 'string' ? row[0] : String(row[0]), 10),
    open: Number.parseFloat(row[1]),
    high: Number.parseFloat(row[2]),
    low: Number.parseFloat(row[3]),
    close: Number.parseFloat(row[4]),
    volume: Number.parseFloat(row[5]),
    quoteVolume: Number.parseFloat(row[6] ?? '0'),
    tradesCount: 0,
    takerBuyVolume: 0,
    takerBuyQuote: 0,
    openInterest: 0,
    isComplete: true,
  }
}

/**
 * 批量将 OKX 原始 K 线数据转换为 CryptoRawRow 数组。
 *
 * @param rows - OKX 原始 K 线数据
 * @param interval - K 线周期
 * @returns CryptoRawRow 数组
 */
export function okxCandlesToRows(rows: string[][], interval: string): CryptoRawRow[] {
  return rows.map((row) => okxCandleRowToRow(row, interval))
}
