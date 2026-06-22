import { describe, it, expect, beforeEach } from 'vitest'
import { indicatorRegistry, registerIndicator, getIndicator } from './registry'
import type { Indicator } from './types'

beforeEach(() => { indicatorRegistry.clear() })

describe('indicatorRegistry', () => {
  const mockInd: Indicator = {
    id: 'test-ind',
    name: 'Test',
    description: '',
    compute: () => ({ indicatorId: 'test-ind', values: [1], latest: 1 }),
  }

  it('注册并查找 indicator', () => {
    registerIndicator(mockInd)
    expect(getIndicator('test-ind')).toBe(mockInd)
  })

  it('重复注册抛错', () => {
    registerIndicator(mockInd)
    expect(() => registerIndicator(mockInd)).toThrow('already registered')
  })

  it('查找未注册的抛错', () => {
    expect(() => getIndicator('unknown')).toThrow('Unknown indicator')
  })
})
