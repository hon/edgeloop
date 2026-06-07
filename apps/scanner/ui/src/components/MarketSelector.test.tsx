import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MarketSelector from './MarketSelector'

afterEach(() => cleanup())

describe('MarketSelector', () => {
  it('渲染两个市场按钮', () => {
    render(<MarketSelector value="tickflow" onChange={() => {}} />)
    expect(screen.getByText(/A股/)).toBeInTheDocument()
    expect(screen.getByText('OKX 永续合约')).toBeInTheDocument()
  })

  it('当前选中的按钮有 active class', () => {
    const { container } = render(
      <MarketSelector value="okx" onChange={() => {}} />,
    )
    const activeBtn = container.querySelector('.market-btn.active')
    expect(activeBtn).toHaveTextContent('OKX 永续合约')
  })

  it('点击按钮触发 onChange', async () => {
    const onChange = vi.fn()
    render(<MarketSelector value="tickflow" onChange={onChange} />)
    await userEvent.click(screen.getByText('OKX 永续合约'))
    expect(onChange).toHaveBeenCalledWith('okx')
  })
})
