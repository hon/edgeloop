import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent, screen } from '@testing-library/react'
import ScanResult from './ScanResult'

const mockMatched = [
  { symbol: 'AAPL', name: 'Apple Inc.', interval: '1d', evidence: { pattern: 'bullish' } },
]

const manyMatches = Array.from({ length: 12 }, (_, i) => ({
  symbol: `SYM${i + 1}`,
  name: `Symbol ${i + 1}`,
  interval: '1d',
  evidence: { tag: `val${i}` },
}))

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

  describe('pagination', () => {
    it('should show first page of results by default', () => {
      render(
        <ScanResult matched={manyMatches} scanning={false} error={null} pageSize={5} />,
      )
      expect(screen.getByText('SYM1')).toBeInTheDocument()
      expect(screen.getByText('SYM5')).toBeInTheDocument()
      expect(screen.queryByText('SYM6')).not.toBeInTheDocument()
    })

    it('should show pagination controls when more than pageSize', () => {
      render(
        <ScanResult matched={manyMatches} scanning={false} error={null} pageSize={5} />,
      )
      // Should show page buttons
      expect(screen.getByText('1')).toBeInTheDocument()
      expect(screen.getByText('2')).toBeInTheDocument()
      expect(screen.getByText('3')).toBeInTheDocument()
    })

    it('should not show pagination when fewer than pageSize', () => {
      render(
        <ScanResult matched={mockMatched} scanning={false} error={null} />,
      )
      expect(screen.queryByText('‹')).not.toBeInTheDocument()
    })

    it('should call onPageChange when clicking page button', () => {
      const onPageChange = vi.fn()
      render(
        <ScanResult
          matched={manyMatches}
          scanning={false}
          error={null}
          pageSize={5}
          onPageChange={onPageChange}
        />,
      )
      fireEvent.click(screen.getByText('2'))
      expect(onPageChange).toHaveBeenCalledWith(2)
    })

    it('should render items for the current page', () => {
      render(
        <ScanResult
          matched={manyMatches}
          scanning={false}
          error={null}
          page={2}
          pageSize={5}
          onPageChange={vi.fn()}
        />,
      )
      expect(screen.getByText('SYM6')).toBeInTheDocument()
      expect(screen.getByText('SYM10')).toBeInTheDocument()
      expect(screen.queryByText('SYM5')).not.toBeInTheDocument()
    })
  })
})
