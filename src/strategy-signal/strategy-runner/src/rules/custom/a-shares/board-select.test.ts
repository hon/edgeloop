import { describe, it, expect } from 'vitest'
import type { Candle } from '@hon/edgeloop-types'
import { boardSelectRule } from './board-select'

/** 构造测试 K 线 */
function mc(close: number): Candle {
  return { open: close, high: close, low: close, close, volume: 1000, timestamp: 0, interval: '1D' as any } as Candle
}

function ctx(symbol?: string) {
  return { symbol, compute: () => { throw new Error('unused') }, evaluateRule: () => null }
}

describe('board-select rule', () => {
  it('主板 60xxxx 在 mainBoard=true 时通过', () => {
    const r = boardSelectRule.evaluate([mc(10)], { mainBoard: true, gem: true, star: true }, ctx('PYTDX:600519'))
    expect(r).not.toBeNull()
    expect(r!.evidence).toContain('主板')
  })

  it('创业板 300xxx 在 gem=true 时通过', () => {
    const r = boardSelectRule.evaluate([mc(10)], { mainBoard: true, gem: true, star: true }, ctx('PYTDX:300750'))
    expect(r).not.toBeNull()
    expect(r!.evidence).toContain('创业板')
  })

  it('科创板 688xxx 在 star=true 时通过', () => {
    const r = boardSelectRule.evaluate([mc(10)], { mainBoard: true, gem: true, star: true }, ctx('PYTDX:688001'))
    expect(r).not.toBeNull()
    expect(r!.evidence).toContain('科创板')
  })

  it('主板在 mainBoard=false 时排除', () => {
    const r = boardSelectRule.evaluate([mc(10)], { mainBoard: false, gem: true, star: true }, ctx('PYTDX:600519'))
    expect(r).toBeNull()
  })

  it('无 symbol 时返回 null', () => {
    const r = boardSelectRule.evaluate([mc(10)], {}, ctx())
    expect(r).toBeNull()
  })

  it('无法识别的代码返回 null', () => {
    const r = boardSelectRule.evaluate([mc(10)], { mainBoard: true, gem: true, star: true }, ctx('PYTDX:999999'))
    expect(r).toBeNull()
  })
})
