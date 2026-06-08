import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import ScanResult from './ScanResult'

afterEach(() => cleanup())

const mockMatched = [
  {
    symbol: 'ALPACA:BTC/USD',
    name: 'BTC/USD',
    interval: '1d' as const,
    evidence: { rsi: '触发信号' },
  },
]

describe('ScanResult', () => {
  it('扫描中显示进度条和扫描计数', () => {
    render(
      <ScanResult matched={[]} scanning={true} error={null} total={100} scanned={30} matchedCount={5} />,
    )
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
    expect(screen.getByText(/已扫描 30\/100/)).toBeInTheDocument()
    expect(screen.getByText(/匹配 5 个/)).toBeInTheDocument()
  })

  it('错误时显示错误信息', () => {
    render(
      <ScanResult matched={[]} scanning={false} error="网络错误" />,
    )
    expect(screen.getByText((content) => content.includes('网络错误'))).toBeInTheDocument()
  })

  it('有结果时渲染标的列表', () => {
    render(
      <ScanResult matched={mockMatched} scanning={false} error={null} />,
    )
    expect(screen.getByText('ALPACA:BTC/USD')).toBeInTheDocument()
    expect(screen.getByText('BTC/USD')).toBeInTheDocument()
    expect(screen.getByText('触发信号')).toBeInTheDocument()
  })

  it('空结果且非扫描态时不显示', () => {
    const { container } = render(
      <ScanResult matched={[]} scanning={false} error={null} />,
    )
    expect(container.innerHTML).toBe('')
  })
})
