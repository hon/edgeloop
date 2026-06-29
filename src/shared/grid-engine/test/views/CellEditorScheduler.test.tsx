import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CellEditorScheduler } from '../../src/views/CellEditorScheduler'
import type { ColumnSchema } from '../../src/types'

// 注册内建类型以使用编辑器
import '../../src/registry/default-types'

const baseColumn: ColumnSchema = { id: 'col', title: 'Col', type: 'text' }

describe('CellEditorScheduler', () => {
  it('renders text input for text type', () => {
    render(
      <CellEditorScheduler
        column={baseColumn}
        value="hello"
        row={{}}
        onChange={vi.fn()}
        onBlur={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    const input = screen.getByDisplayValue('hello')
    expect(input.tagName).toBe('INPUT')
    expect(input).toHaveAttribute('type', 'text')
  })

  it('renders number input for number type', () => {
    const col: ColumnSchema = { ...baseColumn, type: 'number' }
    render(
      <CellEditorScheduler
        column={col}
        value={42}
        row={{}}
        onChange={vi.fn()}
        onBlur={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    const input = screen.getByDisplayValue('42')
    expect(input).toHaveAttribute('type', 'number')
  })

  it('renders checkbox for checkbox type', () => {
    const col: ColumnSchema = { ...baseColumn, type: 'checkbox' }
    render(
      <CellEditorScheduler
        column={col}
        value={true}
        row={{}}
        onChange={vi.fn()}
        onBlur={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    const input = screen.getByRole('checkbox')
    expect(input).toBeInTheDocument()
    expect(input).toBeChecked()
  })

  it('renders select for select type', () => {
    const col: ColumnSchema = { ...baseColumn, type: 'select' }
    render(
      <CellEditorScheduler
        column={col}
        value="A"
        row={{}}
        onChange={vi.fn()}
        onBlur={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    const select = screen.getByRole('combobox')
    expect(select).toBeInTheDocument()
  })

  it('renders date input for date type', () => {
    const col: ColumnSchema = { ...baseColumn, type: 'date' }
    render(
      <CellEditorScheduler
        column={col}
        value="2026-06-29"
        row={{}}
        onChange={vi.fn()}
        onBlur={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    const input = screen.getByDisplayValue('2026-06-29')
    expect(input).toHaveAttribute('type', 'date')
  })

  it('returns null for unregistered type', () => {
    const { container } = render(
      <CellEditorScheduler
        column={{ id: 'x', title: 'X', type: 'unknown-type' as any }}
        value="test"
        row={{}}
        onChange={vi.fn()}
        onBlur={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    expect(container.innerHTML).toBe('')
  })
})
