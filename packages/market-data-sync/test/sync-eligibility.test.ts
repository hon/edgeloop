import { describe, it, expect } from 'vitest'
import { parseIntervalToMs, getWeeklyBoundary, getMonthlyBoundary, isSyncEligible, getEligibleIntervals } from '../src/sync-eligibility'
import type { SyncEligibilityOptions } from '../src/sync-eligibility'

describe('parseIntervalToMs', () => {
  it('3m → 180000', () => {
    expect(parseIntervalToMs('3m')).toBe(180_000)
  })
  it('15m → 900000', () => {
    expect(parseIntervalToMs('15m')).toBe(900_000)
  })
  it('1h → 3600000', () => {
    expect(parseIntervalToMs('1h')).toBe(3_600_000)
  })
  it('4h → 14400000', () => {
    expect(parseIntervalToMs('4h')).toBe(14_400_000)
  })
  it('1D → 86400000', () => {
    expect(parseIntervalToMs('1D')).toBe(86_400_000)
  })
  it('1W → 604800000', () => {
    expect(parseIntervalToMs('1W')).toBe(604_800_000)
  })
  it('1M → 2592000000', () => {
    expect(parseIntervalToMs('1M')).toBe(2_592_000_000)
  })
  it('未知周期抛出错误', () => {
    expect(() => parseIntervalToMs('2x')).toThrow('未知周期')
  })
})

describe('getWeeklyBoundary', () => {
  it('周四 → 回退到本周一 00:00 UTC', () => {
    const thu = new Date('2026-06-11T12:00:00Z').getTime()
    expect(getWeeklyBoundary(thu)).toBe(new Date('2026-06-08T00:00:00Z').getTime())
  })
  it('周一当天 → 回退到当天 00:00 UTC', () => {
    const mon = new Date('2026-06-08T08:30:00Z').getTime()
    expect(getWeeklyBoundary(mon)).toBe(new Date('2026-06-08T00:00:00Z').getTime())
  })
  it('周日 → 回退到上周一 00:00 UTC', () => {
    const sun = new Date('2026-06-14T12:00:00Z').getTime()
    expect(getWeeklyBoundary(sun)).toBe(new Date('2026-06-08T00:00:00Z').getTime())
  })
})

describe('getMonthlyBoundary', () => {
  it('月中 → 回退到本月 1 日 00:00 UTC', () => {
    const mid = new Date('2026-06-15T14:30:00Z').getTime()
    expect(getMonthlyBoundary(mid)).toBe(new Date('2026-06-01T00:00:00Z').getTime())
  })
  it('1 月 1 日 → 回退到当天 00:00 UTC', () => {
    const d = new Date('2026-01-01T10:00:00Z').getTime()
    expect(getMonthlyBoundary(d)).toBe(new Date('2026-01-01T00:00:00Z').getTime())
  })
  it('跨年 → 回退到 1 月 1 日', () => {
    const d = new Date('2027-01-05T10:00:00Z').getTime()
    expect(getMonthlyBoundary(d)).toBe(new Date('2027-01-01T00:00:00Z').getTime())
  })
})

describe('isSyncEligible', () => {
  describe('Crypto 标准周期', () => {
    const baseTime = new Date('2026-06-10T14:35:20Z').getTime()

    it('从未同步过 → true', () => {
      expect(isSyncEligible('1h', undefined, baseTime)).toBe(true)
    })

    it('上次同步在最新 K 线之后 → false', () => {
      const lastSync = new Date('2026-06-10T14:01:00Z').getTime()
      expect(isSyncEligible('1h', lastSync, baseTime)).toBe(false)
    })

    it('上次同步在最新 K 线之前 → true', () => {
      const lastSync = new Date('2026-06-10T13:30:00Z').getTime()
      expect(isSyncEligible('1h', lastSync, baseTime)).toBe(true)
    })

    it('上次同步正好是边界值 → false', () => {
      const lastSync = new Date('2026-06-10T14:00:00Z').getTime()
      expect(isSyncEligible('1h', lastSync, baseTime)).toBe(false)
    })
  })

  describe('minIntervalMs 过滤', () => {
    const now = new Date('2026-06-10T14:35:00Z').getTime()
    const recentSync = new Date('2026-06-10T14:30:00Z').getTime()

    it('距上次同步不足 minInterval → false', () => {
      expect(isSyncEligible('1h', recentSync, now, { minIntervalMs: 600_000 })).toBe(false)
    })

    it('距上次同步超过 minInterval → 按正常逻辑判断', () => {
      expect(isSyncEligible('15m', recentSync, now, { minIntervalMs: 180_000 })).toBe(false)
    })
  })

  describe('A 股 1D 收盘判断', () => {
    const aStockOpts: SyncEligibilityOptions = {
      marketType: 'a-stock',
      closeHour: 15,
      closeMinute: 0,
      timezoneOffsetMin: 480,
    }

    it('收盘前（13:00 CST）→ false', () => {
      const now = new Date('2026-06-10T05:00:00Z').getTime()
      const lastSync = new Date('2026-06-09T07:00:00Z').getTime()
      expect(isSyncEligible('1D', lastSync, now, aStockOpts)).toBe(false)
    })

    it('收盘后（16:00 CST）→ 有昨日之后的新数据 → true', () => {
      const now = new Date('2026-06-10T08:00:00Z').getTime()
      const lastSync = new Date('2026-06-09T07:01:00Z').getTime()
      expect(isSyncEligible('1D', lastSync, now, aStockOpts)).toBe(true)
    })
  })

  describe('1W/1M 日历感知', () => {
    it('1W 周四，本周一已同步 → false', () => {
      const now = new Date('2026-06-11T12:00:00Z').getTime()
      const monday = new Date('2026-06-08T00:00:00Z').getTime()
      const lastSync = monday + 1
      expect(isSyncEligible('1W', lastSync, now)).toBe(false)
    })

    it('1W 周四，上周同步过 → true', () => {
      const now = new Date('2026-06-11T12:00:00Z').getTime()
      const lastSync = new Date('2026-06-05T10:00:00Z').getTime()
      expect(isSyncEligible('1W', lastSync, now)).toBe(true)
    })

    it('1M 月中，本月 2 日已同步 → false', () => {
      const now = new Date('2026-06-15T12:00:00Z').getTime()
      const lastSync = new Date('2026-06-02T10:00:00Z').getTime()
      expect(isSyncEligible('1M', lastSync, now)).toBe(false)
    })

    it('1M 跨月，上月同步过 → true', () => {
      const now = new Date('2026-07-05T12:00:00Z').getTime()
      const lastSync = new Date('2026-06-28T10:00:00Z').getTime()
      expect(isSyncEligible('1M', lastSync, now)).toBe(true)
    })
  })
})

describe('getEligibleIntervals', () => {
  const now = new Date('2026-06-10T14:35:00Z').getTime()

  it('返回按周期升序排列的合格周期', () => {
    const stateGetter = (inv: string) => {
      if (inv === '15m') return new Date('2026-06-10T14:20:00Z').getTime()
      if (inv === '1h') return new Date('2026-06-10T13:00:00Z').getTime()
      return now - 10_000
    }
    expect(getEligibleIntervals(['1D', '1h', '15m', '4h', '3m'], stateGetter, now))
      .toEqual(['15m', '1h'])
  })

  it('全部不合格 → 空数组', () => {
    expect(getEligibleIntervals(['3m', '15m'], () => now - 10_000, now)).toEqual([])
  })

  it('全部从未同步 → 全部返回升序', () => {
    expect(getEligibleIntervals(['1D', '3m', '1h'], () => undefined, now))
      .toEqual(['3m', '1h', '1D'])
  })

  it('支持 minIntervalMs 透传', () => {
    const stateGetter = () => new Date('2026-06-10T14:30:00Z').getTime()
    const testNow = new Date('2026-06-10T14:45:01Z').getTime()
    const optionsMap = { '1h': { minIntervalMs: 600_000 } }
    const eligible = getEligibleIntervals(['1h', '15m'], stateGetter, testNow, optionsMap)
    expect(eligible).toEqual(['15m'])
  })
})
