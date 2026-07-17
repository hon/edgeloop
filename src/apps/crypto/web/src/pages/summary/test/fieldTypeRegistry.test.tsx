import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { getFieldEditor, getFieldViewer, FIELD_TYPES } from '../fieldTypeRegistry'
import type { SummaryFieldDef } from '../summary-api'

describe('fieldTypeRegistry', () => {
  it('FIELD_TYPES 含 7 种类型', () => {
    expect(FIELD_TYPES).toHaveLength(7)
  })

  it('score 编辑组件渲染滑块', () => {
    const Editor = getFieldEditor('score')
    const field: SummaryFieldDef = { id: 'f1', type: 'score', label: '纪律分' }
    render(<Editor field={field} value={80} onChange={() => {}} />)
    expect(screen.getByRole('slider')).toBeTruthy()
  })

  it('tags 展示组件渲染标签', () => {
    const Viewer = getFieldViewer('tags')
    const field: SummaryFieldDef = { id: 'f1', type: 'tags', label: '标签' }
    render(<Viewer field={field} value={['a', 'b']} />)
    expect(screen.getByText('a')).toBeTruthy()
    expect(screen.getByText('b')).toBeTruthy()
  })

  it('select 展示组件渲染选项 label', () => {
    const Viewer = getFieldViewer('select')
    const field: SummaryFieldDef = {
      id: 'f1', type: 'select', label: '方向',
      options: [{ label: '做多', value: 'long' }],
    }
    render(<Viewer field={field} value="long" />)
    expect(screen.getByText('做多')).toBeTruthy()
  })
})
