import { describe, it, expect } from 'vitest'
import { findCHoCHs, findLastCHoCH } from './choch'
import type { Swing } from './zigzag-utils'

function sw(index: number, price: number, type: 'high' | 'low'): Swing {
  return { index, price, type }
}

describe('findCHoCHs', () => {
  it('检出 Bullish CHoCH：下降趋势中第三个高点突破', () => {
    const swings: Swing[] = [
      sw(0, 110, 'high'), sw(1, 100, 'low'),
      sw(2, 108, 'high'), sw(3, 95, 'low'),
      sw(4, 105, 'high'), sw(5, 90, 'low'),
      sw(6, 115, 'high'), sw(7, 98, 'low'),
    ]
    // highs: 110, 108, 105, 115
    // triplet (108,105,115): 108>105 && 115>108 → CHoCH
    const events = findCHoCHs(swings)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      type: 'bullish', swingIndex: 6, triggerSwingIndex: 5,
      brokenLevel: 108, direction: 'up',
    })
  })

  it('检出 Bearish CHoCH：上升趋势中第三个低点跌破', () => {
    const swings: Swing[] = [
      sw(0, 85, 'low'), sw(1, 100, 'high'),
      sw(2, 90, 'low'), sw(3, 110, 'high'),
      sw(4, 95, 'low'), sw(5, 120, 'high'),
      sw(6, 82, 'low'), sw(7, 105, 'high'),
    ]
    // lows: 85, 90, 95, 82
    // triplet (90,95,82): 90<95 && 82<90 → bearish CHoCH
    const events = findCHoCHs(swings)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      type: 'bearish', swingIndex: 6, triggerSwingIndex: 5,
      brokenLevel: 90, direction: 'down',
    })
  })

  it('检出多个 CHoCH 事件（bullish → bearish 完整反转）', () => {
    const swings: Swing[] = [
      // 下降趋势
      sw(0, 110, 'high'), sw(1, 100, 'low'),
      sw(2, 108, 'high'), sw(3, 95, 'low'),
      sw(4, 105, 'high'), sw(5, 90, 'low'),
      sw(6, 115, 'high'), sw(7, 105, 'low'),  // bullish CHoCH at 6
      // 上升趋势
      sw(8, 120, 'high'), sw(9, 108, 'low'),
      sw(10, 125, 'high'), sw(11, 112, 'low'),
      sw(12, 118, 'high'), sw(13, 95, 'low'),  // bearish CHoCH at 13
    ]
    const events = findCHoCHs(swings)
    expect(events).toHaveLength(2)
    expect(events[0].type).toBe('bullish')
    expect(events[0].swingIndex).toBe(6)
    expect(events[1].type).toBe('bearish')
    expect(events[1].swingIndex).toBe(13)
  })

  it('数据不足时返回空数组（swings < 6）', () => {
    expect(findCHoCHs([
      sw(0, 110, 'high'), sw(1, 100, 'low'),
      sw(2, 108, 'high'), sw(3, 95, 'low'),
    ])).toEqual([])
  })

  it('持续上升趋势（HH/HL）→ 不产生 CHoCH', () => {
    const swings: Swing[] = [
      sw(0, 100, 'high'), sw(1, 90, 'low'),
      sw(2, 110, 'high'), sw(3, 95, 'low'),
      sw(4, 120, 'high'), sw(5, 105, 'low'),
      sw(6, 130, 'high'), sw(7, 115, 'low'),
    ]
    expect(findCHoCHs(swings)).toEqual([])
  })

  it('持续下降趋势（LH/LL）→ 不产生 CHoCH', () => {
    const swings: Swing[] = [
      sw(0, 130, 'high'), sw(1, 120, 'low'),
      sw(2, 120, 'high'), sw(3, 110, 'low'),
      sw(4, 110, 'high'), sw(5, 100, 'low'),
      sw(6, 100, 'high'), sw(7, 90, 'low'),
    ]
    expect(findCHoCHs(swings)).toEqual([])
  })
})

describe('findLastCHoCH', () => {
  it('返回最后一个 CHoCH 的 swing 索引', () => {
    const swings: Swing[] = [
      sw(0, 110, 'high'), sw(1, 100, 'low'),
      sw(2, 108, 'high'), sw(3, 95, 'low'),
      sw(4, 105, 'high'), sw(5, 90, 'low'),
      sw(6, 115, 'high'), sw(7, 105, 'low'),  // bullish at 6
      sw(8, 120, 'high'), sw(9, 108, 'low'),
      sw(10, 125, 'high'), sw(11, 112, 'low'),
      sw(12, 118, 'high'), sw(13, 95, 'low'),  // bearish at 13
    ]
    expect(findLastCHoCH(swings)).toBe(13)
  })

  it('无 CHoCH 时返回 null', () => {
    const swings: Swing[] = [
      sw(0, 100, 'high'), sw(1, 90, 'low'),
      sw(2, 110, 'high'), sw(3, 100, 'low'),
      sw(4, 120, 'high'), sw(5, 110, 'low'),
      sw(6, 130, 'high'), sw(7, 120, 'low'),
    ]
    expect(findLastCHoCH(swings)).toBeNull()
  })

  it('仅单个 CHoCH 时返回该索引', () => {
    const swings: Swing[] = [
      sw(0, 110, 'high'), sw(1, 100, 'low'),
      sw(2, 108, 'high'), sw(3, 95, 'low'),
      sw(4, 105, 'high'), sw(5, 90, 'low'),
      sw(6, 115, 'high'), sw(7, 98, 'low'),
    ]
    expect(findLastCHoCH(swings)).toBe(6)
  })
})
