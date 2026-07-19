import { describe, it, expect, beforeEach } from 'vitest'
import {
  formatExchangeTime,
  formatExchangeTimeStr,
  getTimeDisplayPref,
  setTimeDisplayPref,
  type TimeDisplayPref,
} from './exchange-time'

const FIXED_TS = 1784299042000 // 2026-07-17 14:37:22 UTC

describe('exchange-time', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  describe('formatExchangeTime', () => {
    it('默认按 UTC 渲染并带 UTC 后缀', () => {
      localStorage.clear()
      const r = formatExchangeTime(FIXED_TS)
      expect(r.date).toBe('2026-07-17')
      expect(r.time).toBe('14:37:22')
      expect(r.suffix).toBe('UTC')
    })

    it('UTC 显式模式带 UTC 后缀', () => {
      const r = formatExchangeTime(FIXED_TS, 'utc')
      expect(r.suffix).toBe('UTC')
      expect(r.time).toBe('14:37:22')
    })

    it('本地模式带时区偏移后缀（UTC 或 ±HH:MM）', () => {
      const r = formatExchangeTime(FIXED_TS, 'local')
      expect(r.suffix).toMatch(/^(UTC|[+-]\d{2}:\d{2})$/)
    })

    it('字符串时间戳也能解析', () => {
      const r = formatExchangeTime(String(FIXED_TS), 'utc')
      expect(r.date).toBe('2026-07-17')
      expect(r.time).toBe('14:37:22')
    })

    it('非法输入返回空字段且不抛错', () => {
      expect(() => formatExchangeTime(undefined)).not.toThrow()
      expect(() => formatExchangeTime('not-a-number' as unknown as string)).not.toThrow()
      const r = formatExchangeTime('not-a-number' as unknown as string)
      expect(r.date).toBe('')
      expect(r.time).toBe('')
      expect(r.suffix).toBe('')
    })

    it('合法 epoch 0 正常渲染为 1970-01-01（UTC）', () => {
      const r = formatExchangeTime(0, 'utc')
      expect(r.date).toBe('1970-01-01')
      expect(r.time).toBe('00:00:00')
      expect(r.suffix).toBe('UTC')
    })
  })

  describe('formatExchangeTimeStr', () => {
    it('UTC 模式返回 "YYYY-MM-DD HH:MM:SS UTC"', () => {
      expect(formatExchangeTimeStr(FIXED_TS, 'utc')).toBe('2026-07-17 14:37:22 UTC')
    })

    it('默认读取偏好，默认 UTC', () => {
      expect(formatExchangeTimeStr(FIXED_TS)).toBe('2026-07-17 14:37:22 UTC')
    })

    it('非法输入返回空串且不抛错', () => {
      expect(() => formatExchangeTimeStr('abc' as unknown as number)).not.toThrow()
      expect(formatExchangeTimeStr('abc' as unknown as number)).toBe('')
    })
  })

  describe('pref 持久化', () => {
    it('getTimeDisplayPref 默认返回 utc', () => {
      expect(getTimeDisplayPref()).toBe('utc')
    })

    it('setTimeDisplayPref 持久化到 localStorage 并被读取', () => {
      setTimeDisplayPref('local')
      expect(getTimeDisplayPref()).toBe('local')
      expect(localStorage.getItem('edgeloop.timezone-pref')).toBe('local')
    })

    it('非法存储值回退到 utc', () => {
      localStorage.setItem('edgeloop.timezone-pref', 'mars')
      expect(getTimeDisplayPref()).toBe('utc')
    })

    it('setTimeDisplayPref 拒绝非法值', () => {
      setTimeDisplayPref('mars' as TimeDisplayPref)
      // 不写入 localStorage
      expect(localStorage.getItem('edgeloop.timezone-pref')).toBeNull()
      expect(getTimeDisplayPref()).toBe('utc')
    })
  })
})
