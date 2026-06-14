import { describe, it, expect } from 'vitest'
import { ErrorCodes } from './error-codes'
import { AppError } from './app-error'

describe('ErrorCodes', () => {
  it('按层编码定义所有错误码', () => {
    const codes = Object.values(ErrorCodes)

    // 验证所有错误码有数字 code 和字符串 message
    for (const def of codes) {
      expect(typeof def.code).toBe('number')
      expect(typeof def.message).toBe('string')
    }

    // 验证码范围符合分层约定
    const rangeLabel: Record<string, [number, number]> = {
      'market-interface':   [10000, 19999],
      'strategy-signal':    [20000, 29999],
      'trading-engine':     [30000, 39999],
      'ai-orchestrator':    [40000, 49999],
      'data-storage':       [50000, 59999],
      'shared':             [90000, 99999],
    }

    for (const [, [min, max]] of Object.entries(rangeLabel)) {
      const inRange = codes.filter((c) => c.code >= min && c.code <= max)
      expect(inRange.length).toBeGreaterThanOrEqual(1)
    }
  })

  it('每个错误码唯一', () => {
    const codes = Object.values(ErrorCodes).map((c) => c.code)
    const unique = new Set(codes)
    expect(unique.size).toBe(codes.length)
  })

  it('错误码与常量名按层级前缀分离', () => {
    const keyRanges: Record<string, number> = {
      MARKET_:  1,
      STRATEGY_: 2,
      ENGINE_:  3,
      ORCHESTRATOR_: 4,
      STORAGE_: 5,
      SHARED_:  9,
    }

    for (const [prefix, expectedFirst] of Object.entries(keyRanges)) {
      const matched = Object.keys(ErrorCodes).filter((k) => k.startsWith(prefix))
      for (const key of matched) {
        const code = (ErrorCodes as Record<string, { code: number }>)[key].code
        expect(Math.floor(code / 10000)).toBe(expectedFirst)
      }
    }
  })
})

describe('AppError', () => {
  it('通过错误码创建并使用 instanceof 检测', () => {
    const err = new AppError(ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE.code)
    expect(err).toBeInstanceOf(AppError)
    expect(err).toBeInstanceOf(Error)
    expect(err.code).toBe(40003)
  })

  it('未传入 message 时使用默认错误消息', () => {
    const err = new AppError(ErrorCodes.SHARED_PARAM_INVALID.code)
    expect(err.message).toBe('参数校验失败')
  })

  it('传入自定义 message 覆盖默认消息', () => {
    const err = new AppError(ErrorCodes.ORCHESTRATOR_TOOL_NOT_FOUND.code, '自定义工具未找到')
    expect(err.message).toBe('自定义工具未找到')
  })

  it('携带附加调试数据', () => {
    const details = { toolName: 'get_price' }
    const err = new AppError(ErrorCodes.ORCHESTRATOR_TOOL_NOT_FOUND.code, undefined, details)
    expect(err.details).toEqual(details)
  })

  it('未匹配的错误码使用通用消息', () => {
    const err = new AppError(99999)
    expect(err.message).toBe('未知错误 (code: 99999)')
  })

  it('name 属性为 AppError', () => {
    const err = new AppError(ErrorCodes.MARKET_SOURCE_UNAVAILABLE.code)
    expect(err.name).toBe('AppError')
  })
})
