import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import IntervalPicker from './IntervalPicker'

afterEach(() => cleanup())

describe('IntervalPicker', () => {
  it('渲染所有周期选项', () => {
    render(<IntervalPicker value="1D" onChange={() => {}} />)
    expect(screen.getByText('3m')).toBeInTheDocument()
    expect(screen.getByText('15m')).toBeInTheDocument()
    expect(screen.getByText('1h')).toBeInTheDocument()
    expect(screen.getByText('4h')).toBeInTheDocument()
    expect(screen.getByText('1D')).toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(5)
  })

  it('当前选中的按钮有 active class', () => {
    const { container } = render(
      <IntervalPicker value="1h" onChange={() => {}} />,
    )
    const activeBtn = container.querySelector('.interval-btn.active')
    expect(activeBtn).toHaveTextContent('1h')
  })

  it('点击按钮触发 onChange', async () => {
    const onChange = vi.fn()
    render(<IntervalPicker value="1D" onChange={onChange} />)
    await userEvent.click(screen.getByText('4h'))
    expect(onChange).toHaveBeenCalledWith('4h')
  })
})
