import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent, screen } from '@testing-library/react'
import ScanButton from './ScanButton'

describe('ScanButton', () => {
  it('should show start text when idle', () => {
    render(<ScanButton disabled={false} scanning={false} onClick={() => {}} />)
    expect(screen.getByText('🚀 开始扫描')).toBeInTheDocument()
  })

  it('should show scanning text when scanning', () => {
    render(<ScanButton disabled={false} scanning={true} onClick={() => {}} />)
    expect(screen.getByText('⏳ 扫描中...')).toBeInTheDocument()
  })

  it('should show retry text when auto-retrying', () => {
    render(
      <ScanButton
        disabled={false}
        scanning={true}
        onClick={() => {}}
        autoRetrying={true}
        retryAttempt={1}
        maxRetries={3}
      />,
    )
    expect(screen.getByText('⏳ 重试中 (1/3)')).toBeInTheDocument()
  })

  it('should be disabled when scanning', () => {
    render(<ScanButton disabled={false} scanning={true} onClick={() => {}} />)
    expect(screen.getByRole('button')).toBeDisabled()
  })

  it('should be disabled when disabled prop is true', () => {
    render(<ScanButton disabled={true} scanning={false} onClick={() => {}} />)
    expect(screen.getByRole('button')).toBeDisabled()
  })

  it('should call onClick when clicked', () => {
    const onClick = vi.fn()
    render(<ScanButton disabled={false} scanning={false} onClick={onClick} />)
    fireEvent.click(screen.getByRole('button'))
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
