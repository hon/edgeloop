import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent, screen } from '@testing-library/react'
import MarketSelector from './MarketSelector'

describe('MarketSelector', () => {
  it('should render options', () => {
    const onChange = vi.fn()
    render(<MarketSelector value="okx" onChange={onChange} />)

    expect(screen.getByText('🇨🇳 A股')).toBeInTheDocument()
    expect(screen.getByText('OKX 永续合约')).toBeInTheDocument()
  })

  it('should call onChange on click', () => {
    const onChange = vi.fn()
    render(<MarketSelector value="tickflow" onChange={onChange} />)

    fireEvent.click(screen.getByText('OKX 永续合约'))
    expect(onChange).toHaveBeenCalledWith('okx')
  })

  it('should use custom label when provided', () => {
    const onChange = vi.fn()
    render(<MarketSelector value="okx" onChange={onChange} label="选择交易所" />)

    expect(screen.getByText('选择交易所')).toBeInTheDocument()
  })

  it('should use custom options when provided', () => {
    const onChange = vi.fn()
    const options = [{ value: 'custom', label: '自定义市场' }]
    render(<MarketSelector value="" onChange={onChange} options={options} />)

    expect(screen.getByText('自定义市场')).toBeInTheDocument()
    expect(screen.queryByText('🇨🇳 A股')).not.toBeInTheDocument()
  })
})
