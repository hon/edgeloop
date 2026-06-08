import { describe, expect, it } from 'vitest'
import { DEFAULT_RECONNECTION_CONFIG } from './reconnection'
import type { ReconnectionConfig } from './reconnection'

describe('DEFAULT_RECONNECTION_CONFIG', () => {
  it('has default maxRetries of 3', () => {
    expect(DEFAULT_RECONNECTION_CONFIG.maxRetries).toBe(3)
  })

  it('has default baseDelay of 1000', () => {
    expect(DEFAULT_RECONNECTION_CONFIG.baseDelay).toBe(1000)
  })

  it('has exponentialBackoff enabled by default', () => {
    expect(DEFAULT_RECONNECTION_CONFIG.exponentialBackoff).toBe(true)
  })

  it('shouldReconnect is undefined by default', () => {
    expect(DEFAULT_RECONNECTION_CONFIG.shouldReconnect).toBeUndefined()
  })
})

describe('ReconnectionConfig type', () => {
  it('accepts a valid config object', () => {
    const config: ReconnectionConfig = {
      maxRetries: 5,
      baseDelay: 2000,
      exponentialBackoff: false,
      shouldReconnect: () => true,
    }
    expect(config.maxRetries).toBe(5)
  })
})
