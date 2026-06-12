/**
 * 根据 A 股证券代码自动识别交易所后缀。
 *
 * 上交所: 60xxxx（主板）、68xxxx（科创板）
 * 深交所: 00xxxx（主板）、30xxxx（创业板）
 * 北交所: 4xxxxx、8xxxxx
 *
 * @param symbol - 六位证券代码（如 '600519'）或已带后缀的代码
 * @returns 带交易所后缀的完整代码（如 '600519.SH'）
 *
 * @example
 * ```ts
 * getAStockSuffix('600519')  // '600519.SH'
 * getAStockSuffix('300750')  // '300750.SZ'
 * getAStockSuffix('831445')  // '831445.BJ'
 * getAStockSuffix('688981.SH') // '688981.SH'（已带后缀则不处理）
 * ```
 */
export function getAStockSuffix(symbol: string): string {
  if (symbol.includes('.')) return symbol

  // 上交所: 60xxxx, 68xxxx
  if (/^(60|68)/.test(symbol)) return `${symbol}.SH`

  // 深交所: 00xxxx, 30xxxx
  if (/^(00|30)/.test(symbol)) return `${symbol}.SZ`

  // 北交所: 4xxxxx, 8xxxxx
  if (/^(4|8)/.test(symbol)) return `${symbol}.BJ`

  // 无法识别则保底 SH（保持向后兼容）
  return `${symbol}.SH`
}
