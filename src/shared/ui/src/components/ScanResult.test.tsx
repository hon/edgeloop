import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent, screen } from '@testing-library/react'
import ScanResult from './ScanResult'

const mockMatched = [
  { symbol: 'AAPL', name: 'Apple Inc.', interval: '1d', evidence: { pattern: 'bullish' } },
]

describe('ScanResult', () => {
  it('should show error message', () => {
    render(
      <ScanResult
        matched={[]}
        scanning={false}
        error="网络错误"
        needsManualRetry={true}
        onRetry={vi.fn()}
      />,
    )
    expect(screen.getByText(/网络错误/)).toBeInTheDocument()
  })

  it('should show retry button when needs manual retry', () => {
    const onRetry = vi.fn()
    render(
      <ScanResult
        matched={[]}
        scanning={false}
        error="网络错误"
        needsManualRetry={true}
        onRetry={onRetry}
      />,
    )

    const retryBtn = screen.getByText('🔄 重试')
    fireEvent.click(retryBtn)
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('should show connecting text when scanning with total=0', () => {
    render(<ScanResult matched={[]} scanning={true} error={null} total={0} />)
    expect(screen.getByText('正在连接扫描服务...')).toBeInTheDocument()
  })

  it('should show progress when scanning with total > 0', () => {
    render(
      <ScanResult
        matched={[]}
        scanning={true}
        error={null}
        total={100}
        scanned={30}
        matchedCount={2}
      />,
    )
    expect(screen.getByText('已扫描 30/100，匹配 2 个')).toBeInTheDocument()
  })

  it('should show matched results', () => {
    render(<ScanResult matched={mockMatched} scanning={false} error={null} />)
    expect(screen.getByText('AAPL')).toBeInTheDocument()
    expect(screen.getByText('Apple Inc.')).toBeInTheDocument()
  })

  it('should show empty result when scanCompleted and no matches', () => {
    render(
      <ScanResult
        matched={[]}
        scanning={false}
        error={null}
        scanCompleted={true}
      />,
    )
    expect(screen.getByText('扫描完成，没有匹配标的')).toBeInTheDocument()
  })

  it('should return null when idle and no data', () => {
    const { container } = render(
      <ScanResult matched={[]} scanning={false} error={null} />,
    )
    expect(container.innerHTML).toBe('')
  })
})
