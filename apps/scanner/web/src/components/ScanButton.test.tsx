import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ScanButton from './ScanButton'

afterEach(() => cleanup())

describe('ScanButton', () => {
  it('无选中规则时 disabled', () => {
    render(<ScanButton disabled={true} scanning={false} onClick={() => {}} />)
    const btn = screen.getByRole('button')
    expect(btn).toBeDisabled()
  })

  it('扫描中显示 loading 文本且 disabled', () => {
    render(<ScanButton disabled={false} scanning={true} onClick={() => {}} />)
    const btn = screen.getByRole('button')
    expect(btn).toBeDisabled()
    expect(btn).toHaveTextContent(/扫描中/)
  })

  it('可点击时触发 onClick', async () => {
    const onClick = vi.fn()
    render(<ScanButton disabled={false} scanning={false} onClick={onClick} />)
    await userEvent.click(screen.getByRole('button'))
    expect(onClick).toHaveBeenCalledOnce()
  })
})

describe('ScanButton retry state', () => {
  it('autoRetrying 时显示重试进度', () => {
    render(
      <ScanButton
        disabled={false} scanning={true}
        autoRetrying={true} retryAttempt={2} maxRetries={3}
        onClick={() => {}}
      />,
    )
    const btn = screen.getByRole('button')
    expect(btn).toBeDisabled()
    expect(btn).toHaveTextContent(/重试中.*\(2\/3\)/)
  })
})
