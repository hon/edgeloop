import { describe, expect, it } from 'vitest'
import { interval } from './interval'

describe('interval', () => {
  it('creates valid interval for "1m"', () => {
    expect(interval('1m')).toBe('1m')
  })

  it('creates valid interval for "5h"', () => {
    expect(interval('5h')).toBe('5h')
  })

  it('creates valid interval for "1d"', () => {
    expect(interval('1d')).toBe('1d')
  })

  it('creates valid interval for "1w"', () => {
    expect(interval('1w')).toBe('1w')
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
})
