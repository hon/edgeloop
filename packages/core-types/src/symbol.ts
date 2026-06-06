/** 交易对描述符，将 `EXCHANGE:BASE/QUOTE` 格式拆解为结构化字段 */
export interface SymbolDescriptor {
  /** 交易所标识，如 `'ALPACA'`, `'OKX'`, `'BINANCE'` */
  exchange: string
  /** 基础资产，如 `'BTC'`, `'AAPL'` */
  base: string
  /** 计价资产，如 `'USD'`, `'USDT'`（可选，现货交易对使用） */
  quote?: string
  /** 可选后缀，用于区分同交易所同标的的不同合约类型 */
  suffix?: string
}

/**
 * 解析交易对字符串为结构化描述符。
 *
 * 支持格式：`EXCHANGE:BASE` 或 `EXCHANGE:BASE/QUOTE`。
 *
 * @param s - 交易对字符串
 * @returns 结构化描述符
 *
 * @example
 * ```ts
 * parseSymbol('ALPACA:BTC/USD')
 * // => { exchange: 'ALPACA', base: 'BTC', quote: 'USD' }
 *
 * parseSymbol('OKX:BTC-USDT-SWAP')
 * // => { exchange: 'OKX', base: 'BTC-USDT-SWAP' }
 * ```
 */
export function parseSymbol(s: string): SymbolDescriptor {
  const [exchange, rest] = s.split(':')
  const parts = rest.split('/')
  const result: SymbolDescriptor = { exchange, base: parts[0] }
  if (parts.length > 1) result.quote = parts[1]
  return result
}
