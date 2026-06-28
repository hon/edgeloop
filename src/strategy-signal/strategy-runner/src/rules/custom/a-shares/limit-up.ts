import type { Rule } from '../../types'

/**
 * 从 symbol 提取 6 位代码。
 */
function getCode(symbol: string): string {
  const parts = symbol.split(':')
  return parts[1] ?? ''
}

/**
 * 根据代码前缀获取板块涨跌幅比例。
 *
 * @returns 主板 0.10，创业板/科创板 0.20
 */
function getLimitRatio(code: string): number {
  if (/^60/.test(code) || /^00/.test(code)) return 0.10
  return 0.20
}

/**
 * 涨停检测规则——判断最新 K 线是否触及涨停板。
 *
 * 算法：
 * 1. 取前一根 K 线收盘价作为前收盘
 * 2. 根据 symbol 代码前缀确定板块涨跌幅比例
 * 3. 涨停价 = round(前收盘 × (1 + 比例), 2)
 * 4. 今日最高价 >= 涨停价 → 触及涨停
 *
 * 需要至少 2 根 K 线（前一日 + 今日）。
 *
 * @param params - 无参数
 */
export const limitUpRule: Rule = {
  id: 'limit-up',
  name: '涨停检测',
  description: '检测最新 K 线是否触及涨停板',
  evaluate(candles, _params, ctx) {
    if (candles.length < 2) return null
    if (!ctx.symbol) return null

    const code = getCode(ctx.symbol)
    const ratio = getLimitRatio(code)
    const prevClose = candles[candles.length - 2].close
    const today = candles[candles.length - 1]

    if (prevClose <= 0 || today.high <= 0) return null

    const limitPrice = Math.round(prevClose * (1 + ratio) * 100) / 100
    const hit = today.high >= limitPrice

    if (!hit) return null

    return {
      factorId: 'limit-up',
      value: 1,
      confidence: 1,
      evidence: `涨停价=${limitPrice.toFixed(2)}，最高=${today.high.toFixed(2)}，涨幅限制=${(ratio * 100).toFixed(0)}%`,
      params: { limitPrice, todayHigh: today.high, ratio },
      timestamp: Date.now(),
    }
  },
}
