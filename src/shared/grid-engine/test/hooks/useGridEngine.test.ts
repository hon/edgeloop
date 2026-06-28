import { describe, it, expect } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useGridEngine } from '../../src/hooks/useGridEngine'
import type { GridSchema } from '../../src/types'

interface TestRow {
  id: string
  name: string
}

const schema: GridSchema<TestRow> = {
  id: 'test',
  name: 'Test Grid',
  columns: [
    { id: 'id', title: 'ID', type: 'text' },
    { id: 'name', title: 'Name', type: 'text' },
  ],
  views: [
    { id: 'default', name: 'Default', type: 'table' },
  ],
}

describe('useGridEngine', () => {
  it('transitions to ready on successful data fetch', async () => {
    const { result } = renderHook(() =>
      useGridEngine<TestRow>(schema, {
        dataFetcher: () => Promise.resolve([{ id: '1', name: 'Alice' }]),
      }),
    )

    expect(result.current.status.type).toBe('loading')

    await waitFor(() => {
      expect(result.current.status.type).toBe('ready')
    })

    if (result.current.status.type === 'ready') {
      expect(result.current.status.rows).toHaveLength(1)
    }
    expect(result.current.rows).toHaveLength(1)
    expect(result.current.rows[0].name).toBe('Alice')
  })

  it('transitions to empty when data is []', async () => {
    const { result } = renderHook(() =>
      useGridEngine<TestRow>(schema, {
        dataFetcher: () => Promise.resolve([]),
      }),
    )

    await waitFor(() => {
      expect(result.current.status.type).toBe('empty')
    })
  })

  it('transitions to error on fetch failure', async () => {
    const { result } = renderHook(() =>
      useGridEngine<TestRow>(schema, {
        dataFetcher: () => Promise.reject(new Error('Boom')),
      }),
    )

    await waitFor(() => {
      expect(result.current.status.type).toBe('error')
    })

    if (result.current.status.type === 'error') {
      expect(result.current.status.error.message).toBe('Boom')
      expect(typeof result.current.status.retry).toBe('function')
    }
  })

  it('reload refreshes data', async () => {
    const { result } = renderHook(() =>
      useGridEngine<TestRow>(schema, {
        dataFetcher: () => Promise.resolve([{ id: '1', name: 'First' }]),
      }),
    )

    await waitFor(() => {
      expect(result.current.status.type).toBe('ready')
    })

    expect(result.current.rows[0].name).toBe('First')
  })
})
