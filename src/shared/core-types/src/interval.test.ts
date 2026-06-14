import { describe, expect, it } from 'vitest'
import { interval } from './interval'

describe('interval', () => {
  it('creates valid interval for "1m"', () => {
    expect(interval('1m')).toBe('1m')
  })

  it('creates valid interval for "5h"', () => {
    expect(interval('5h')).toBe('5h')
  })

  it('creates valid interval for "1D" (day, uppercase)', () => {
    expect(interval('1D')).toBe('1D')
  })

  it('creates valid interval for "1W" (week, uppercase)', () => {
    expect(interval('1W')).toBe('1W')
  })

  it('creates valid interval for "1M" (month, uppercase)', () => {
    expect(interval('1M')).toBe('1M')
  })

  it('creates valid interval for "30s" (seconds)', () => {
    expect(interval('30s')).toBe('30s')
  })

  it('throws for invalid format "abc"', () => {
    expect(() => interval('abc')).toThrow('无效的周期格式')
  })

  it('throws for missing unit "1"', () => {
    expect(() => interval('1')).toThrow('无效的周期格式')
  })

  it('throws for unknown unit "1x"', () => {
    expect(() => interval('1x')).toThrow('无效的周期格式')
  })

  it('throws for empty string', () => {
    expect(() => interval('')).toThrow('无效的周期格式')
  })

  it('throws for old lowercase "1d" (must use "1D")', () => {
    expect(() => interval('1d')).toThrow('无效的周期格式')
  })

  it('throws for old lowercase "1w" (must use "1W")', () => {
    expect(() => interval('1w')).toThrow('无效的周期格式')
  })
})
