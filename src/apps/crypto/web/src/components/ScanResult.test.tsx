import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ScanResult from './ScanResult'

afterEach(() => cleanup())

const mockMatched = [
  {
    symbol: 'OKX:BTC-USDT-SWAP',
    name: 'BTC/USDT',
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
    expect(screen.getByText('OKX:BTC-USDT-SWAP')).toBeInTheDocument()
    expect(screen.getByText('BTC/USDT')).toBeInTheDocument()
    expect(screen.getByText('触发信号')).toBeInTheDocument()
  })

  it('从未扫描时显示空白', () => {
    const { container } = render(
      <ScanResult matched={[]} scanning={false} error={null} total={0} />,
    )
    expect(container.innerHTML).toBe('')
  })

  it('正在连接时显示连接提示而非 0/0', () => {
    render(
      <ScanResult matched={[]} scanning={true} error={null} total={0} />,
    )
    expect(screen.getByText(/正在连接扫描服务/)).toBeInTheDocument()
    expect(screen.queryByText(/0\/0/)).not.toBeInTheDocument()
  })

  it('扫描完成无线索时显示提示', () => {
    render(
      <ScanResult matched={[]} scanning={false} error={null} total={100} scanned={100} matchedCount={0} scanCompleted={true} />,
    )
    expect(screen.getByText(/没有匹配标的/)).toBeInTheDocument()
  })

  it('扫描完成无线索（0 标的）也显示提示', () => {
    render(
      <ScanResult matched={[]} scanning={false} error={null} total={0} scanned={0} matchedCount={0} scanCompleted={true} />,
    )
    expect(screen.getByText(/没有匹配标的/)).toBeInTheDocument()
  })
})

describe('ScanResult retry', () => {
  it('autoRetrying=true 时显示重试进度', () => {
    render(
      <ScanResult
        matched={[]} scanning={true} error={null}
        total={100} scanned={30} matchedCount={5}
        autoRetrying={true} retryAttempt={1} maxRetries={2}
      />,
    )
    expect(screen.getByText(/重试中.*\(1\/2\)/)).toBeInTheDocument()
  })

  it('needsManualRetry=true 时显示错误和重试按钮', () => {
    const onRetry = vi.fn()
    render(
      <ScanResult
        matched={[]} scanning={false} error="网络连接失败"
        needsManualRetry={true} onRetry={onRetry}
      />,
    )
    expect(screen.getByText(/网络连接失败/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /重试/ })).toBeInTheDocument()
  })

  it('点击重试按钮触发 onRetry', async () => {
    const onRetry = vi.fn()
    render(
      <ScanResult
        matched={[]} scanning={false} error="超时"
        needsManualRetry={true} onRetry={onRetry}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: /重试/ }))
    expect(onRetry).toHaveBeenCalledOnce()
  })
})
