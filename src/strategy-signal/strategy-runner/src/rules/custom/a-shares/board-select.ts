import type { Rule } from '../../types'

/**
 * 提取 symbol 中的 6 位代码（如 PYTDX:600519 → 600519）。
 */
function getCode(symbol: string): string {
  const parts = symbol.split(':')
  return parts[1] ?? ''
}

/**
 * 根据 A 股代码前缀判定板块。
 *
 * @returns 'main' | 'gem' | 'star' | null
 */
function getSegment(code: string): 'main' | 'gem' | 'star' | null {
  if (/^60/.test(code)) return 'main'
  if (/^00/.test(code)) return 'main'
  if (/^300|^301/.test(code)) return 'gem'
  if (/^688|^689/.test(code)) return 'star'
  return null
}

/**
 * 板块选择规则——根据 symbol 代码前缀过滤 A 股板块。
 *
 * 用户通过 3 个 checkbox 参数选择需要扫描的板块：
 * - mainBoard: 主板（60/00 开头，10% 涨跌幅）
 * - gem: 创业板（30 开头，20% 涨跌幅）
 * - star: 科创板（688 开头，20% 涨跌幅）
 *
 * 默认全选。未勾选的板块对应股票将被排除。
 */
export const boardSelectRule: Rule = {
  id: 'board-select',
  name: '板块选择',
  description: '按主板/创业板/科创板过滤 A 股标的',
  paramsSchema: [
    { key: 'mainBoard', label: '主板 (10%)', type: 'checkbox', default: true },
    { key: 'gem', label: '创业板 (20%)', type: 'checkbox', default: true },
    { key: 'star', label: '科创板 (20%)', type: 'checkbox', default: true },
  ],
  evaluate(_candles, params, ctx) {
    if (!ctx.symbol) return null
    const code = getCode(ctx.symbol)
    const seg = getSegment(code)
    if (!seg) return null

    const mainBoard = params.mainBoard !== false
    const gem = params.gem !== false
    const star = params.star !== false

    const allowed = (seg === 'main' && mainBoard) || (seg === 'gem' && gem) || (seg === 'star' && star)
    if (!allowed) return null

    return {
      factorId: 'board-select',
      value: 1,
      confidence: 1,
      evidence: `板块: ${seg === 'main' ? '主板' : seg === 'gem' ? '创业板' : '科创板'}`,
      params: { mainBoard, gem, star },
      timestamp: Date.now(),
    }
  },
}
