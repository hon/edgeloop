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

  describe('列分组', () => {
    it('同一 groupId 的列合并为嵌套 ColumnDef', () => {
      const cols: ColumnSchema[] = [
        { id: 'symbol', title: 'Symbol', type: 'text' },
        { id: 'entry', title: '入场价', type: 'price', groupId: 'trade-info', groupTitle: '交易信息' },
        { id: 'exit', title: '出场价', type: 'price', groupId: 'trade-info' },
        { id: 'review', title: '复盘', type: 'markdown' },
      ]
      const defs = createTanStackColumns(cols, columnHelper)
      // 期望输出: [symbol, { group: trade-info }, review]
      expect(defs).toHaveLength(3)

      // 第一个是独立列
      expect(defs[0].id).toBe('symbol')

      // 第二个是组列
      const group = defs[1] as Record<string, unknown>
      expect(group.id).toBe('group:trade-info')
      expect(group.columns).toBeDefined()
      expect((group.columns as unknown[])).toHaveLength(2)
      expect((group.columns as Array<{ id: string }>)[0].id).toBe('entry')
      expect((group.columns as Array<{ id: string }>)[1].id).toBe('exit')
      expect(group.enableSorting).toBe(false)
      expect(group.enableColumnFilter).toBe(false)

      // 第三个是独立列
      expect(defs[2].id).toBe('review')
    })

    it('groupTitle 从组内首个列取值', () => {
      const cols: ColumnSchema[] = [
        { id: 'a', title: 'A', type: 'text', groupId: 'g1', groupTitle: '组一' },
        { id: 'b', title: 'B', type: 'text', groupId: 'g1', groupTitle: '不该用' },
      ]
      const defs = createTanStackColumns(cols, columnHelper)
      const group = defs[0] as { id: string; header: () => string; columns: unknown[] }
      expect(group.id).toBe('group:g1')
      expect(group.columns).toHaveLength(2)
      expect(group.header()).toBe('组一')
    })

    it('多个不同组并列输出', () => {
      const cols: ColumnSchema[] = [
        { id: 'a', title: 'A', type: 'text', groupId: 'left', groupTitle: '左侧' },
        { id: 'b', title: 'B', type: 'text', groupId: 'left' },
        { id: 'c', title: 'C', type: 'text' },
        { id: 'd', title: 'D', type: 'text', groupId: 'right', groupTitle: '右侧' },
      ]
      const defs = createTanStackColumns(cols, columnHelper)
      expect(defs).toHaveLength(3)
      expect((defs[0] as Record<string, unknown>).id).toBe('group:left')
      expect((defs[1] as Record<string, unknown>).id).toBe('c')
      expect((defs[2] as Record<string, unknown>).id).toBe('group:right')
    })

    it('单列组仍输出嵌套结构', () => {
      const cols: ColumnSchema[] = [
        { id: 'a', title: 'A', type: 'text', groupId: 'alone', groupTitle: '单列组' },
      ]
      const defs = createTanStackColumns(cols, columnHelper)
      const group = defs[0] as { id: string; header: () => string; columns: unknown[] }
      expect(group.id).toBe('group:alone')
      expect(group.columns).toHaveLength(1)
      expect((group.columns as Array<{ id: string }>)[0].id).toBe('a')
    })

    it('全部有 groupId 时全部分组', () => {
      const cols: ColumnSchema[] = [
        { id: 'a', title: 'A', type: 'text', groupId: 'g1', groupTitle: 'G1' },
        { id: 'b', title: 'B', type: 'text', groupId: 'g1' },
        { id: 'c', title: 'C', type: 'text', groupId: 'g2', groupTitle: 'G2' },
        { id: 'd', title: 'D', type: 'text', groupId: 'g2' },
      ]
      const defs = createTanStackColumns(cols, columnHelper)
      expect(defs).toHaveLength(2)
      expect((defs[0] as Record<string, unknown>).id).toBe('group:g1')
      expect((defs[1] as Record<string, unknown>).id).toBe('group:g2')
    })

    it('同 groupId 被隔断时分裂为两个独立组', () => {
      const cols: ColumnSchema[] = [
        { id: 'a', title: 'A', type: 'text', groupId: 'dup', groupTitle: '组A' },
        { id: 'b', title: 'B', type: 'text', groupId: 'dup' },
        { id: 'c', title: 'C', type: 'text' },
        { id: 'd', title: 'D', type: 'text', groupId: 'dup', groupTitle: '组A-续' },
      ]
      const defs = createTanStackColumns(cols, columnHelper)
      expect(defs).toHaveLength(3)
      expect((defs[0] as Record<string, unknown>).id).toBe('group:dup')
      expect(((defs[0] as Record<string, unknown>).columns as unknown[])).toHaveLength(2)
      expect((defs[1] as Record<string, unknown>).id).toBe('c')
      expect((defs[2] as Record<string, unknown>).id).toBe('group:dup')
      expect(((defs[2] as Record<string, unknown>).columns as unknown[])).toHaveLength(1)
    })

    it('无 groupId 时行为不变', () => {
      const cols: ColumnSchema[] = [
        { id: 'id', title: 'ID', type: 'text' },
        { id: 'name', title: 'Name', type: 'text' },
      ]
      const defs = createTanStackColumns(cols, columnHelper)
      expect(defs).toHaveLength(2)
      expect('columns' in defs[0]).toBe(false)
      expect('columns' in defs[1]).toBe(false)
    })
  })
})
