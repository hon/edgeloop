import { describe, it, expect, beforeEach } from 'vitest'
import {
  registerColumnType,
  getColumnType,
  getRegisteredTypes,
  isColumnTypeRegistered,
} from '../../src/registry/ColumnTypeRegistry'
import type { ColumnTypeDefinition, CellRenderer, CellEditor, CellFormatter } from '../../src/types'
import React from 'react'

/** 辅助：创建最小可用 ColumnTypeDefinition */
function makeDef(type: string): ColumnTypeDefinition {
  const noop: CellRenderer = (v) => React.createElement('span', null, String(v))
  const noopEditor: CellEditor = ({ value, onChange, onBlur }) =>
    React.createElement('input', { value: String(value ?? ''), onChange: (e: unknown) => onChange((e as React.ChangeEvent<HTMLInputElement>).target.value), onBlur })
  const noopFmt: CellFormatter = (v) => String(v ?? '')
  return { type: type as never, renderer: noop, editor: noopEditor, formatter: noopFmt }
}

describe('ColumnTypeRegistry', () => {
  it('register + get round-trip', () => {
    const def = makeDef('my-type')
    registerColumnType(def)
    expect(getColumnType('my-type')).toBe(def)
  })

  it('returns undefined for unregistered type', () => {
    expect(getColumnType('nonexistent' as never)).toBeUndefined()
  })

  it('throws on duplicate registration', () => {
    const def = makeDef('dup-type')
    registerColumnType(def)
    expect(() => registerColumnType(def)).toThrow('Column type "dup-type" is already registered')
  })

  it('lists all registered types', () => {
    const def1 = makeDef('list-a')
    const def2 = makeDef('list-b')
    registerColumnType(def1)
    registerColumnType(def2)
    const types = getRegisteredTypes()
    expect(types).toContain('list-a')
    expect(types).toContain('list-b')
  })

  it('isColumnTypeRegistered returns correct boolean', () => {
    registerColumnType(makeDef('check-me'))
    expect(isColumnTypeRegistered('check-me' as never)).toBe(true)
    expect(isColumnTypeRegistered('not-there' as never)).toBe(false)
  })
})
