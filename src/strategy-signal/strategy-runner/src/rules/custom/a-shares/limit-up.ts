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
 * 涨停检测规则——判断最新 K 线是否触及/封住涨停板。
 *
 * 算法（严格四舍五入到分）：
 * 1. 取前一根 K 线收盘价作为前收盘
 * 2. 根据 symbol 代码前缀确定板块涨跌幅比例
 * 3. 涨停价 = round(前收盘 × (1 + 比例), 2)
 * 4. 根据 mode 参数取今日最高价（touch）或收盘价（close）
 * 5. 目标价 == 涨停价（精确到分）→ 涨停
 *
 * 需要至少 2 根 K 线（前一日 + 今日）。
 *
 * @param params.mode - 检测模式：'close'（收盘封板，默认）/ 'touch'（盘中触及）
 */
export const limitUpRule: Rule = {
  id: 'limit-up',
  name: '涨停检测',
  description: '检测最新 K 线是否触及涨停板（收盘封板/盘中触及可选）',
  paramsSchema: [
    { key: 'mode', label: '检测模式', type: 'select', default: 'close', options: [
      { value: 'close', label: '收盘封板' },
      { value: 'touch', label: '盘中触及' },
    ]},
  ],
  evaluate(candles, params, ctx) {
    if (candles.length < 2) return null
    if (!ctx.symbol) return null

    const code = getCode(ctx.symbol)
    const ratio = getLimitRatio(code)
    const prevClose = candles[candles.length - 2].close
    const today = candles[candles.length - 1]
    const mode = (params.mode as string) ?? 'close'

    if (prevClose <= 0) return null

    // 涨停价 = round(前收盘 × (1 + 比例), 2)
    const limitPrice = Math.round(prevClose * (1 + ratio) * 100) / 100
    // 实际涨停涨幅（基于四舍五入后的涨停价反算）
    const actualPct = ((limitPrice - prevClose) / prevClose * 100).toFixed(2)

    const targetPrice = mode === 'close' ? today.close : today.high
    if (targetPrice <= 0) return null

    // 精确到分比较：双方都 round 到 2 位小数再比较
    const hit = Math.round(targetPrice * 100) === Math.round(limitPrice * 100)
    if (!hit) return null

    const modeLabel = mode === 'close' ? '收盘封板' : '盘中触及'
    return {
      factorId: 'limit-up',
      value: 1,
      confidence: 1,
      evidence: `涨停价=${limitPrice.toFixed(2)}（${actualPct}%），${mode === 'close' ? '收盘' : '最高'}=${targetPrice.toFixed(2)}`,
      params: { mode, limitPrice, targetPrice, ratio, actualPct: Number(actualPct) },
      timestamp: Date.now(),
    }
  },
}
