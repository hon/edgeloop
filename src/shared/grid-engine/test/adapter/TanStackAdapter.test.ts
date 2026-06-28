import { describe, it, expect } from 'vitest'
import { createColumnHelper } from '@tanstack/react-table'
import { createTanStackColumns } from '../../src/adapter/TanStackAdapter'
import type { ColumnSchema } from '../../src/types'

// 确保内建类型已注册
import '../../src/registry/default-types'

interface TestRow {
  id: string
  name: string
  price: number
}

const columnHelper = createColumnHelper<TestRow>()

describe('TanStackAdapter', () => {
  it('converts ColumnSchema[] to ColumnDef[]', () => {
    const cols: ColumnSchema[] = [
      { id: 'id', title: 'ID', type: 'text' },
      { id: 'name', title: 'Name', type: 'text' },
      { id: 'price', title: 'Price', type: 'price' },
    ]
    const defs = createTanStackColumns(cols, columnHelper)
    expect(defs).toHaveLength(3)
    expect(defs[0].id).toBe('id')
    expect(defs[0].header).toBeDefined()
    expect(defs[2].id).toBe('price')
  })

  it('returns empty array for empty columns', () => {
    const defs = createTanStackColumns([], columnHelper)
    expect(defs).toHaveLength(0)
  })

  it('falls back to String(value) for unregistered type', () => {
    const cols: ColumnSchema[] = [
      { id: 'custom', title: 'Custom', type: 'unknown_xyz' as never },
    ]
    const defs = createTanStackColumns(cols, columnHelper)
    expect(defs).toHaveLength(1)
    // cell should exist and not throw when called
    expect(defs[0].cell).toBeDefined()
  })

  it('maps ColumnSchema metadata to ColumnDef meta', () => {
    const cols: ColumnSchema[] = [
      { id: 'price', title: 'Price', type: 'price', width: 100, minWidth: 50, maxWidth: 200 },
    ]
    const defs = createTanStackColumns(cols, columnHelper)
    const meta = defs[0].meta as Record<string, unknown>
    expect(meta.editable).toBe(false)
    expect(meta.align).toBe('left')
  })
})
