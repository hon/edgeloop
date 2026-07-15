/**
 * OKX instId → 中文名称映射表。
 *
 * 覆盖主流永续和现货品种。未知品种回退显示 instId 本身。
 * ponytail: 静态映射表，后续可从 OKX /api/v5/public/instruments 自动同步
 */
export const SYMBOL_MAP: Record<string, string> = {
  // 永续合约
  'BTC-USDT-SWAP': 'BTC/USDT 永续',
  'ETH-USDT-SWAP': 'ETH/USDT 永续',
  'SOL-USDT-SWAP': 'SOL/USDT 永续',
  'XRP-USDT-SWAP': 'XRP/USDT 永续',
  'BNB-USDT-SWAP': 'BNB/USDT 永续',
  'DOGE-USDT-SWAP': 'DOGE/USDT 永续',
  'ADA-USDT-SWAP': 'ADA/USDT 永续',
  'AVAX-USDT-SWAP': 'AVAX/USDT 永续',
  'DOT-USDT-SWAP': 'DOT/USDT 永续',
  'LINK-USDT-SWAP': 'LINK/USDT 永续',
  'MATIC-USDT-SWAP': 'MATIC/USDT 永续',
  'NEAR-USDT-SWAP': 'NEAR/USDT 永续',
  'ATOM-USDT-SWAP': 'ATOM/USDT 永续',
  'ARB-USDT-SWAP': 'ARB/USDT 永续',
  'OP-USDT-SWAP': 'OP/USDT 永续',
  'FET-USDT-SWAP': 'FET/USDT 永续',
  'WIF-USDT-SWAP': 'WIF/USDT 永续',
  'PEPE-USDT-SWAP': 'PEPE/USDT 永续',
  'SUI-USDT-SWAP': 'SUI/USDT 永续',
  'APT-USDT-SWAP': 'APT/USDT 永续',
  'SEI-USDT-SWAP': 'SEI/USDT 永续',
  'TIA-USDT-SWAP': 'TIA/USDT 永续',
  'INJ-USDT-SWAP': 'INJ/USDT 永续',
  'RUNE-USDT-SWAP': 'RUNE/USDT 永续',
  'FTM-USDT-SWAP': 'FTM/USDT 永续',
  'ALGO-USDT-SWAP': 'ALGO/USDT 永续',
  'EGLD-USDT-SWAP': 'EGLD/USDT 永续',

  // 现货
  'BTC-USDT': 'BTC/USDT',
  'ETH-USDT': 'ETH/USDT',
  'SOL-USDT': 'SOL/USDT',
  'XRP-USDT': 'XRP/USDT',
  'BNB-USDT': 'BNB/USDT',
  'DOGE-USDT': 'DOGE/USDT',
}

/**
 * 将 OKX instId 转换为可读名称。
 * 已知品种查表返回（如 "BTC/USDT 永续"），
 * 未知品种自动推导：移除 -SWAP 后缀，将 BASE-QUOTE 格式转为 BASE/QUOTE。
 *
 * @example
 * getSymbolName('BTC-USDT-SWAP') // => "BTC/USDT 永续"
 * getSymbolName('PUMP-USDT-SWAP') // => "PUMP/USDT"
 * getSymbolName('UNKNOWN-FORMAT') // => "UNKNOWN-FORMAT"
 */
export function getSymbolName(instId: string): string {
  if (SYMBOL_MAP[instId]) return SYMBOL_MAP[instId]
  // ponytail: 简单格式推导，后续需要时从 OKX instruments API 全量同步
  const base = instId.replace(/-SWAP$/, '')
  const parts = base.split('-')
  if (parts.length === 2) return parts.join('/')
  return instId
}
