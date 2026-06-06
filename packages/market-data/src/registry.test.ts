import { Observable } from 'rxjs'
import { beforeEach, describe, expect, it } from 'vitest'
import type { DataSourcePlugin } from './plugin'
import { Registry } from './registry'

describe('Registry', () => {
  let registry: Registry
  let mockPlugin: DataSourcePlugin

  beforeEach(() => {
    registry = new Registry()
    mockPlugin = {
      id: 'test',
      availableSymbols: async () => [],
      connect: async () => {},
      disconnect: async () => {},
      subscribe: () => new Observable(),
      unsubscribe: () => {},
      fetchHistorical: async () => [],
    }
  })

  it('registers a plugin', () => {
    registry.register('test', mockPlugin)
    expect(registry.availablePlugins()).toEqual(['test'])
  })

  it('throws when registering duplicate id', () => {
    registry.register('test', mockPlugin)
    expect(() => registry.register('test', mockPlugin)).toThrow('already registered')
  })

  it('creates a registered plugin', () => {
    registry.register('test', mockPlugin)
    const instance = registry.create('test', {})
    expect(instance).toBe(mockPlugin)
  })

  it('throws when creating unregistered plugin', () => {
    expect(() => registry.create('unknown', {})).toThrow('is not registered')
  })

  it('returns empty list when no plugins registered', () => {
    expect(registry.availablePlugins()).toEqual([])
  })
})
