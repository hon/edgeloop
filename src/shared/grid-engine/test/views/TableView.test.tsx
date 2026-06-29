/**
 * TableView 组件测试。
 *
 * 覆盖 GridStatus 四种状态渲染、列可见性控制、独立模式、CSS 类名、列类型渲染器、行点击。
 */

import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TableView } from '../../src/views/TableView'
import { registerColumnType, getRegisteredTypes } from '../../src/registry'
import type { ColumnSchema, GridEngine, GridStatus, ViewSchema } from '../../src/types'

// 注册 default-types 以获取 text/price 等渲染器
import '../../src/registry/default-types'

interface TestRow {
  id: string
  name: string
  price: number
}

const columns: ColumnSchema[] = [
  { id: 'id', title: 'ID', type: 'text', width: 80 },
  { id: 'name', title: '名称', type: 'text', width: 150 },
  { id: 'price', title: '价格', type: 'price', width: 120 },
]

function mockEngine(overrides?: Partial<GridEngine<TestRow>>): GridEngine<TestRow> {
  return {
    getRows: vi.fn(() => []),
    addRow: vi.fn(),
    updateRow: vi.fn(),
    deleteRow: vi.fn(),
    addColumn: vi.fn(),
    moveColumn: vi.fn(),
    hideColumn: vi.fn(),
    showColumn: vi.fn(),
    setView: vi.fn(),
    getCurrentView: vi.fn(() => defaultView()),
    updateCurrentView: vi.fn(),
    sort: vi.fn(),
    filter: vi.fn(),
    group: vi.fn(),
    status: { type: 'ready', rows: [] },
    reload: vi.fn(),
    subscribe: vi.fn(() => vi.fn()),
    ...overrides,
  } as GridEngine<TestRow>
}

function defaultView(): ViewSchema {
  return { id: 'table', name: '表格', type: 'table' }
}

const sampleRows: TestRow[] = [
  { id: '1', name: 'Alice', price: 100 },
  { id: '2', name: 'Bob', price: 200 },
]

describe('TableView', () => {
  describe('GridStatus 状态渲染', () => {
    it('renders loading state', () => {
      const engine = mockEngine({ status: { type: 'loading' } })
      render(<TableView engine={engine} rows={[]} columns={columns} />)
      expect(screen.getByText('加载中...')).toBeInTheDocument()
    })

    it('renders error state with retry button', async () => {
      const reload = vi.fn()
      const engine = mockEngine({
        status: { type: 'error', error: new Error('网络错误'), retry: () => reload() },
        reload,
      })
      render(<TableView engine={engine} rows={[]} columns={columns} />)

      expect(screen.getByText('网络错误')).toBeInTheDocument()
      const retryBtn = screen.getByText('重试')
      await userEvent.click(retryBtn)
      expect(reload).toHaveBeenCalledTimes(1)
    })

    it('renders empty state with default message', () => {
      const engine = mockEngine({ status: { type: 'empty' } })
      render(<TableView engine={engine} rows={[]} columns={columns} />)
      expect(screen.getByText('暂无数据')).toBeInTheDocument()
    })

    it('renders empty state with custom message', () => {
      const engine = mockEngine({ status: { type: 'empty', message: '没有交易记录' } })
      render(<TableView engine={engine} rows={[]} columns={columns} />)
      expect(screen.getByText('没有交易记录')).toBeInTheDocument()
    })
  })

  describe('就绪状态渲染', () => {
    it('renders column headers', () => {
      const engine = mockEngine()
      render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      expect(screen.getByText('ID')).toBeInTheDocument()
      expect(screen.getByText('名称')).toBeInTheDocument()
      expect(screen.getByText('价格')).toBeInTheDocument()
    })

    it('renders row data', () => {
      const engine = mockEngine()
      render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      expect(screen.getByText('Alice')).toBeInTheDocument()
      expect(screen.getByText('Bob')).toBeInTheDocument()
    })

    it('renders correct number of rows', () => {
      const engine = mockEngine()
      const { container } = render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      const rows = container.querySelectorAll('.ge-body-row')
      expect(rows).toHaveLength(2)
    })

    it('uses ColumnTypeRegistry renderer for price column', () => {
      const engine = mockEngine()
      render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      expect(screen.getByText('100.00')).toBeInTheDocument()
      expect(screen.getByText('200.00')).toBeInTheDocument()
    })
  })

  describe('列可见性控制', () => {
    it('hides columns listed in hiddenColumns', () => {
      const engine = mockEngine({
        getCurrentView: vi.fn(() => ({
          ...defaultView(),
          hiddenColumns: ['price'],
        })),
      })
      render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      expect(screen.getByText('ID')).toBeInTheDocument()
      expect(screen.getByText('名称')).toBeInTheDocument()
      expect(screen.queryByText('价格')).not.toBeInTheDocument()
    })

    it('shows all columns when hiddenColumns is undefined', () => {
      const engine = mockEngine()
      render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      expect(screen.getByText('ID')).toBeInTheDocument()
      expect(screen.getByText('名称')).toBeInTheDocument()
      expect(screen.getByText('价格')).toBeInTheDocument()
    })
  })

  describe('独立模式（无 engine）', () => {
    it('renders data table without engine', () => {
      render(<TableView rows={sampleRows} columns={columns} />)

      expect(screen.getByText('Alice')).toBeInTheDocument()
      expect(screen.getByText('Bob')).toBeInTheDocument()
    })

    it('renders empty state when rows is empty in standalone mode', () => {
      render(<TableView rows={[]} columns={columns} />)

      expect(screen.getByText('暂无数据')).toBeInTheDocument()
    })
  })

  describe('CSS 类名', () => {
    it('has ge-table class on <table>', () => {
      const engine = mockEngine()
      const { container } = render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      const table = container.querySelector('.ge-table')
      expect(table).toBeInTheDocument()
    })

    it('has ge-th on header cells', () => {
      const engine = mockEngine()
      const { container } = render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      const headers = container.querySelectorAll('.ge-th')
      expect(headers).toHaveLength(3)
    })

    it('has ge-td on body cells', () => {
      const engine = mockEngine()
      const { container } = render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      const cells = container.querySelectorAll('.ge-td')
      expect(cells.length).toBeGreaterThan(0)
    })

    it('has ge-header-row and ge-body-row classes', () => {
      const engine = mockEngine()
      const { container } = render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      expect(container.querySelector('.ge-header-row')).toBeInTheDocument()
      expect(container.querySelector('.ge-body-row')).toBeInTheDocument()
    })
  })

  describe('行点击回调', () => {
    it('calls onRowClick when a row is clicked', async () => {
      const engine = mockEngine()
      const onRowClick = vi.fn()
      render(<TableView engine={engine} rows={sampleRows} columns={columns} onRowClick={onRowClick} />)

      const row = screen.getByText('Alice').closest('.ge-body-row')!
      await userEvent.click(row)

      expect(onRowClick).toHaveBeenCalledTimes(1)
      expect(onRowClick).toHaveBeenCalledWith(sampleRows[0])
    })
  })

  describe('className prop', () => {
    it('applies custom className to <table>', () => {
      const engine = mockEngine()
      const { container } = render(
        <TableView engine={engine} rows={sampleRows} columns={columns} className="my-grid" />,
      )

      const table = container.querySelector('.ge-table')
      expect(table).toHaveClass('my-grid')
    })
  })

  describe('ARIA 属性', () => {
    it('table has role="grid"', () => {
      const engine = mockEngine()
      const { container } = render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      const table = container.querySelector('.ge-table')
      expect(table).toHaveAttribute('role', 'grid')
    })

    it('column headers have role="columnheader"', () => {
      const engine = mockEngine()
      const { container } = render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      const headers = container.querySelectorAll('.ge-th')
      headers.forEach((th) => {
        expect(th).toHaveAttribute('role', 'columnheader')
      })
    })

    it('body cells have role="gridcell"', () => {
      const engine = mockEngine()
      const { container } = render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      const cells = container.querySelectorAll('.ge-td')
      expect(cells.length).toBeGreaterThan(0)
      cells.forEach((td) => {
        expect(td).toHaveAttribute('role', 'gridcell')
      })
    })

    it('body rows have aria-rowindex', () => {
      const engine = mockEngine()
      const { container } = render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      const rows_ = container.querySelectorAll('.ge-body-row')
      rows_.forEach((row, i) => {
        expect(row).toHaveAttribute('aria-rowindex', String(i + 1))
      })
    })

    it('non-editable cells have aria-readonly="true"', () => {
      const engine = mockEngine()
      const { container } = render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      const cells = container.querySelectorAll('.ge-td')
      cells.forEach((td) => {
        expect(td).toHaveAttribute('aria-readonly', 'true')
      })
    })
  })

  describe('Cell 编辑', () => {
    it('renders editor when editable cell is clicked', async () => {
      const colsWithEditable: ColumnSchema[] = [
        { id: 'name', title: '名称', type: 'text', editable: true },
        { id: 'price', title: '价格', type: 'price', width: 120, editable: true },
      ]
      const engine = mockEngine()

      render(<TableView engine={engine} rows={sampleRows} columns={colsWithEditable} />)

      const cells = screen.getAllByRole('gridcell')
      await userEvent.click(cells[0])

      await waitFor(() => {
        const cellsAfter = screen.getAllByRole('gridcell')
        const editor = cellsAfter[0].querySelector('input')
        expect(editor).toBeInTheDocument()
      })
    })

    it('calls onCellChange when editor blurs', async () => {
      const onCellChange = vi.fn()
      const colsWithEditable: ColumnSchema[] = [
        { id: 'name', title: '名称', type: 'text', editable: true },
      ]
      const engine = mockEngine()

      render(
        <TableView
          engine={engine}
          rows={sampleRows}
          columns={colsWithEditable}
          onCellChange={onCellChange}
        />,
      )

      const cells = screen.getAllByRole('gridcell')
      await userEvent.click(cells[0])

      await waitFor(() => {
        expect(cells[0].querySelector('input')).toBeInTheDocument()
      })

      // 模拟输入后 blur
      const input = cells[0].querySelector('input')!
      await userEvent.type(input, 'NewName')
      input.blur()

      await waitFor(() => {
        expect(onCellChange).toHaveBeenCalled()
      })
    })
  })

  describe('键盘导航', () => {
    it('table has tabIndex={0} to receive keyboard focus', () => {
      const engine = mockEngine()
      const { container } = render(<TableView engine={engine} rows={sampleRows} columns={columns} />)

      const table = container.querySelector('.ge-table')
      expect(table).toHaveAttribute('tabindex', '0')
    })

    it('enters edit mode on Enter key when cell is editable', async () => {
      const colsWithEditable: ColumnSchema[] = [
        { id: 'name', title: '名称', type: 'text', editable: true },
      ]
      const engine = mockEngine()

      render(<TableView engine={engine} rows={sampleRows} columns={colsWithEditable} />)

      const table = document.querySelector('.ge-table')!
      ;(table as HTMLElement).focus()
      // ArrowDown sets focusedCell
      fireEvent.keyDown(table, { key: 'ArrowDown' })
      // Enter on focused cell enters edit mode
      fireEvent.keyDown(table, { key: 'Enter' })

      await waitFor(() => {
        const cells = screen.getAllByRole('gridcell')
        const editor = cells[0].querySelector('input')
        expect(editor).toBeInTheDocument()
      })
    })

    it('cancels edit on Escape key', async () => {
      const colsWithEditable: ColumnSchema[] = [
        { id: 'name', title: '名称', type: 'text', editable: true },
      ]
      const engine = mockEngine()

      render(<TableView engine={engine} rows={sampleRows} columns={colsWithEditable} />)

      // 先进入编辑模式
      const cells = screen.getAllByRole('gridcell')
      await userEvent.click(cells[0])

      await waitFor(() => {
        expect(cells[0].querySelector('input')).toBeInTheDocument()
      })

      // 按 Escape
      const table = document.querySelector('.ge-table')!
      fireEvent.keyDown(table, { key: 'Escape' })

      await waitFor(() => {
        const cellsAfter = screen.getAllByRole('gridcell')
        expect(cellsAfter[0].querySelector('input')).toBeNull()
      })
    })
  })
})
