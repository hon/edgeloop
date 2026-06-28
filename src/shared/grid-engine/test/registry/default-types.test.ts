import { describe, it, expect } from 'vitest'
import { getRegisteredTypes, getColumnType } from '../../src/registry'

describe('built-in column types', () => {
  it('registers 9 built-in types on import', () => {
    const types = getRegisteredTypes()
    expect(types).toContain('text')
    expect(types).toContain('number')
    expect(types).toContain('price')
    expect(types).toContain('date')
    expect(types).toContain('select')
    expect(types).toContain('checkbox')
    expect(types).toContain('rating')
    expect(types).toContain('tag')
    expect(types).toContain('link')
  })

  it('all built-in types have renderer, editor, and formatter', () => {
    for (const type of ['text', 'number', 'price', 'date', 'select', 'checkbox', 'rating', 'tag', 'link']) {
      const def = getColumnType(type)
      expect(def).toBeDefined()
      expect(def!.renderer).toBeDefined()
      expect(def!.editor).toBeDefined()
      expect(def!.formatter).toBeDefined()
    }
  })
})
