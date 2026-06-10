import { describe, it, expect } from 'vitest'
import { parseIntervalToMs, getWeeklyBoundary, getMonthlyBoundary } from '../src/sync-eligibility'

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
