import { describe, it, expect } from 'vitest'
import { formatExchangeTime, formatExchangeTimeStr } from './exchange-time'

// 1784299042000 = OKX cTime epoch（UTC 毫秒），UTC 14:37:22 → 客户端（UTC+8）显示 2026-07-17 22:37:22
const FIXED_TS = 1784299042000

describe('exchange-time', () => {
  describe('formatExchangeTime', () => {
    it('默认按 OKX 展示时区（UTC+8）渲染，不附加时区后缀', () => {
      const r = formatExchangeTime(FIXED_TS)
      expect(r.date).toBe('2026-07-17')
      expect(r.time).toBe('22:37:22')
      expect(r.suffix).toBe('')
    })

    it('字符串时间戳也能解析', () => {
      const r = formatExchangeTime(String(FIXED_TS))
      expect(r.date).toBe('2026-07-17')
      expect(r.time).toBe('22:37:22')
    })

    it('ISO 日期字符串也能解析（如 2026-07-19T07:41:40.776Z → 北京时间）', () => {
      const r = formatExchangeTime('2026-07-19T07:41:40.776Z')
      expect(r.date).toBe('2026-07-19')
      expect(r.time).toBe('15:41:40')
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
      const r = formatExchangeTime(0)
      expect(r.date).toBe('1970-01-01')
      expect(r.time).toBe('08:00:00')
      expect(r.suffix).toBe('')
    })

    it('真实订单 3751486712994258944 对齐 OKX 客户端北京时间', () => {
      // PG 实测 c_time epoch 1784305416000（UTC 16:23:36）；OKX 客户端（UTC+8）显示 2026/07/18 00:23:36
      const r = formatExchangeTime(1784305416000)
      expect(r.date).toBe('2026-07-18')
      expect(r.time).toBe('00:23:36')
      expect(r.suffix).toBe('')
    })
  })

  describe('formatExchangeTimeStr', () => {
    it('返回 "YYYY-MM-DD HH:MM:SS"（无时区后缀）', () => {
      expect(formatExchangeTimeStr(FIXED_TS)).toBe('2026-07-17 22:37:22')
    })

    it('非法输入返回空串且不抛错', () => {
      expect(() => formatExchangeTimeStr('abc' as unknown as number)).not.toThrow()
      expect(formatExchangeTimeStr('abc' as unknown as number)).toBe('')
    })
  })
})
