import { describe, it, expect, beforeEach } from 'vitest'
import {
  formatExchangeTime,
  formatExchangeTimeStr,
  getTimeDisplayPref,
  setTimeDisplayPref,
  type TimeDisplayPref,
} from './exchange-time'

// 1784299042000 = OKX cTime epoch（UTC 毫秒），UTC 14:37:22 → 客户端（UTC+8）显示 2026-07-17 22:37:22
const FIXED_TS = 1784299042000

describe('exchange-time', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  describe('formatExchangeTime', () => {
    it('默认按 OKX 展示时区（UTC+8）渲染并带 UTC+8 后缀', () => {
      localStorage.clear()
      const r = formatExchangeTime(FIXED_TS)
      expect(r.date).toBe('2026-07-17')
      expect(r.time).toBe('22:37:22')
      expect(r.suffix).toBe('UTC+8')
    })

    it('UTC 显式模式对齐 OKX 客户端时间（UTC+8 后缀）', () => {
      const r = formatExchangeTime(FIXED_TS, 'utc')
      expect(r.suffix).toBe('UTC+8')
      expect(r.time).toBe('22:37:22')
      expect(r.date).toBe('2026-07-17')
    })

    it('本地模式带时区偏移后缀（UTC 或 ±HH:MM）', () => {
      const r = formatExchangeTime(FIXED_TS, 'local')
      expect(r.suffix).toMatch(/^(UTC|[+-]\d{2}:\d{2})$/)
    })

    it('字符串时间戳也能解析', () => {
      const r = formatExchangeTime(String(FIXED_TS), 'utc')
      expect(r.date).toBe('2026-07-17')
      expect(r.time).toBe('22:37:22')
    })

    it('非法输入返回空字段且不抛错', () => {
      expect(() => formatExchangeTime(undefined)).not.toThrow()
      expect(() => formatExchangeTime('not-a-number' as unknown as string)).not.toThrow()
      const r = formatExchangeTime('not-a-number' as unknown as string)
      expect(r.date).toBe('')
      expect(r.time).toBe('')
      expect(r.suffix).toBe('')
    })

    it('合法 epoch 0 正常渲染为 1970-01-01（OKX UTC+8 展示 08:00:00）', () => {
      const r = formatExchangeTime(0, 'utc')
      expect(r.date).toBe('1970-01-01')
      expect(r.time).toBe('08:00:00')
      expect(r.suffix).toBe('UTC+8')
    })

    it('真实订单 3751486712994258944 对齐 OKX 客户端北京时间', () => {
      // PG 实测 c_time epoch 1784305416000（UTC 16:23:36）；OKX 客户端（UTC+8）显示 2026/07/18 00:23:36
      const r = formatExchangeTime(1784305416000, 'utc')
      expect(r.date).toBe('2026-07-18')
      expect(r.time).toBe('00:23:36')
      expect(r.suffix).toBe('UTC+8')
    })
  })

  describe('formatExchangeTimeStr', () => {
    it('UTC 模式返回 "YYYY-MM-DD HH:MM:SS UTC+8"', () => {
      expect(formatExchangeTimeStr(FIXED_TS, 'utc')).toBe('2026-07-17 22:37:22 UTC+8')
    })

    it('默认读取偏好，默认 UTC+8（对齐 OKX）', () => {
      expect(formatExchangeTimeStr(FIXED_TS)).toBe('2026-07-17 22:37:22 UTC+8')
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
