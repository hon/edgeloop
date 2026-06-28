import { describe, it, expect } from 'vitest'
import { createGridEngine } from '../../src/engine/GridEngine'
import type { GridSchema } from '../../src/types'

interface TradeRow {
  id: string
  symbol: string
  price: number
  date: number
}

const baseSchema: GridSchema<TradeRow> = {
  id: 'trade-log',
  name: 'Trade Log',
  columns: [
    { id: 'id', title: 'ID', type: 'text' },
    { id: 'symbol', title: 'Symbol', type: 'text' },
    { id: 'price', title: 'Price', type: 'price' },
    { id: 'date', title: 'Date', type: 'date' },
  ],
  views: [
    { id: 'default', name: 'Default', type: 'table' },
    { id: 'sorted', name: 'Sorted', type: 'table', sort: [{ columnId: 'price', direction: 'asc' }] },
  ],
}

const sampleData: TradeRow[] = [
  { id: '1', symbol: 'BTC/USD', price: 50000, date: 1719000000000 },
  { id: '2', symbol: 'ETH/USD', price: 3000, date: 1719100000000 },
  { id: '3', symbol: 'SOL/USD', price: 150, date: 1719200000000 },
]

function makeEngine(data: TradeRow[] = sampleData) {
  return createGridEngine<TradeRow>(baseSchema, {
    dataFetcher: () => Promise.resolve(data),
  })
}

describe('GridEngine', () => {
  it('throws when views is empty', () => {
    expect(() =>
      createGridEngine({ ...baseSchema, views: [] }, {
        dataFetcher: () => Promise.resolve([]),
      }),
    ).toThrow('GridSchema.views must contain at least one view')
  })

  it('getRows returns data after dataFetcher resolves', async () => {
    const engine = makeEngine()
    await engine.reload()
    const rows = engine.getRows()
    expect(rows).toHaveLength(3)
  })

  it('status transitions: loading -> ready', async () => {
    const engine = createGridEngine<TradeRow>(baseSchema, {
      dataFetcher: () => Promise.resolve(sampleData),
    })
    expect(engine.status.type).toBe('loading')
    await engine.reload()
    expect(engine.status.type).toBe('ready')
    if (engine.status.type === 'ready') {
      expect(engine.status.rows).toHaveLength(3)
    }
  })

  it('status transitions: loading -> error', async () => {
    const engine = createGridEngine<TradeRow>(baseSchema, {
      dataFetcher: () => Promise.reject(new Error('Network error')),
    })
    await engine.reload()
    expect(engine.status.type).toBe('error')
    if (engine.status.type === 'error') {
      expect(engine.status.error.message).toBe('Network error')
      expect(typeof engine.status.retry).toBe('function')
    }
  })

  it('status: empty when dataFetcher returns []', async () => {
    const engine = createGridEngine<TradeRow>(baseSchema, {
      dataFetcher: () => Promise.resolve([]),
    })
    await engine.reload()
    expect(engine.status.type).toBe('empty')
    if (engine.status.type === 'empty') {
      expect(engine.status.message).toBe('暂无数据')
    }
  })

  it('addRow appends locally', async () => {
    const engine = makeEngine()
    await engine.reload()
    await engine.addRow({ id: '4', symbol: 'DOT/USD', price: 10, date: 1719300000000 })
    expect(engine.getRows()).toHaveLength(4)
  })

  it('updateRow modifies existing row', async () => {
    const engine = makeEngine()
    await engine.reload()
    await engine.updateRow('1', { price: 99999 })
    const row = engine.getRows().find((r) => r.id === '1')
    expect(row?.price).toBe(99999)
  })

  it('updateRow throws on non-existent id', async () => {
    const engine = makeEngine()
    await engine.reload()
    await expect(engine.updateRow('nonexistent', { price: 0 })).rejects.toThrow('not found')
  })

  it('deleteRow removes row', async () => {
    const engine = makeEngine()
    await engine.reload()
    await engine.deleteRow('1')
    expect(engine.getRows()).toHaveLength(2)
    expect(engine.getRows().find((r) => r.id === '1')).toBeUndefined()
  })

  it('setView switches to named view', async () => {
    const engine = makeEngine()
    await engine.reload()
    engine.setView('sorted')
    expect(engine.getCurrentView().id).toBe('sorted')
  })

  it('setView throws on unknown view', () => {
    const engine = makeEngine()
    expect(() => engine.setView('nonexistent')).toThrow('not found in schema')
  })

  it('sort orders rows correctly', async () => {
    const engine = makeEngine()
    await engine.reload()
    engine.sort([{ columnId: 'price', direction: 'asc' }])
    const rows = engine.getRows()
    expect(rows[0].price).toBeLessThanOrEqual(rows[1].price)
    expect(rows[1].price).toBeLessThanOrEqual(rows[2].price)
  })

  it('filter returns matching rows', async () => {
    const engine = makeEngine()
    await engine.reload()
    engine.filter([{ columnId: 'symbol', operator: 'equals', value: 'BTC/USD' }])
    const rows = engine.getRows()
    expect(rows).toHaveLength(1)
    expect(rows[0].symbol).toBe('BTC/USD')
  })

  it('addColumn throws on duplicate column id', async () => {
    const engine = makeEngine()
    await engine.reload()
    expect(() => engine.addColumn({ id: 'symbol', title: 'Dup', type: 'text' })).toThrow('already exists')
  })

  it('hideColumn + showColumn', async () => {
    const engine = makeEngine()
    await engine.reload()
    engine.hideColumn('symbol')
    expect(engine.getCurrentView().hiddenColumns).toContain('symbol')
    engine.showColumn('symbol')
    expect(engine.getCurrentView().hiddenColumns).not.toContain('symbol')
  })

  it('subscribe notifies on data change', async () => {
    const engine = makeEngine()
    await engine.reload()
    const calls: TradeRow[][] = []
    engine.subscribe((r) => calls.push(r))
    await engine.addRow({ id: '4', symbol: 'DOT/USD', price: 10, date: 1719300000000 })
    expect(calls.length).toBeGreaterThanOrEqual(1)
  })

  it('subscribe returns unsubscribe function', async () => {
    const engine = makeEngine()
    await engine.reload()
    const calls: TradeRow[][] = []
    const unsub = engine.subscribe((r) => calls.push(r))
    unsub()
    await engine.addRow({ id: '4', symbol: 'DOT/USD', price: 10, date: 1719300000000 })
    // unsubscribe should prevent further calls
    const callCount = calls.length
    await engine.addRow({ id: '5', symbol: 'ADA/USD', price: 1, date: 1719400000000 })
    expect(calls.length).toBe(callCount)
  })

  it('updateCurrentView patches current view', async () => {
    const engine = makeEngine()
    await engine.reload()
    engine.updateCurrentView({ name: 'Modified' })
    expect(engine.getCurrentView().name).toBe('Modified')
  })
})
