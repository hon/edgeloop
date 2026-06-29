import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ScannerPage from './pages/ScannerPage'
import { server } from './test/mocks/server'
import { errorHandlers } from './test/mocks/handlers'

afterEach(() => cleanup())

describe('ScannerPage 集成测试', () => {
  it('首次加载时获取规则列表并渲染', async () => {
    render(<ScannerPage />)
    await waitFor(() => {
      expect(screen.getByText('RSI')).toBeInTheDocument()
    })
    expect(screen.getByText('MACD')).toBeInTheDocument()
    expect(screen.getByText('布林带')).toBeInTheDocument()
  })

  it('不显示交易所选择器', () => {
    render(<ScannerPage />)
    expect(screen.queryByText('选择交易所')).not.toBeInTheDocument()
  })

  it('完整流程：扫描 → 显示结果', async () => {
    render(<ScannerPage />)
    await screen.findByText('RSI')

    await userEvent.click(screen.getByText('RSI'))
    await userEvent.click(screen.getByRole('button', { name: /开始扫描/ }))

    await waitFor(() => {
      expect(screen.getByRole('progressbar')).toBeInTheDocument()
    })

    await waitFor(() => {
      expect(screen.getByText('OKX:BTC-USDT-SWAP')).toBeInTheDocument()
    })
    expect(screen.getByText('触发信号')).toBeInTheDocument()
  })

  it('API 报错时显示错误信息', async () => {
    server.use(...errorHandlers.rules500)
    render(<ScannerPage />)
    await waitFor(() => {
      expect(screen.getByText(/请求失败/)).toBeInTheDocument()
    }, { timeout: 5000 })
  })

  it('扫描结果为空时不显示结果', async () => {
    render(<ScannerPage />)
    await screen.findByText('RSI')

    server.use(...errorHandlers.emptyScanStream)
    await userEvent.click(screen.getByText('RSI'))
    await userEvent.click(screen.getByRole('button', { name: /开始扫描/ }))

    await waitFor(() => {
      expect(screen.queryByText('OKX:BTC-USDT-SWAP')).not.toBeInTheDocument()
    })
  })
})

describe('ScannerPage retry', () => {
  it('扫描失败后显示错误信息和重试按钮', async () => {
    server.use(...errorHandlers.scanStream500)

    render(<ScannerPage />)
    await screen.findByText('RSI')
    await userEvent.click(screen.getByText('RSI'))
    await userEvent.click(screen.getByRole('button', { name: /开始扫描/ }))

    await waitFor(() => {
      expect(screen.getByText(/请求失败/)).toBeInTheDocument()
    }, { timeout: 15000 })
    expect(screen.getByRole('button', { name: /重试/ })).toBeInTheDocument()

    server.resetHandlers()
  })

  it('点击重试按钮后重新扫描', async () => {
    server.use(...errorHandlers.scanStream500)

    render(<ScannerPage />)
    await screen.findByText('RSI')
    await userEvent.click(screen.getByText('RSI'))
    await userEvent.click(screen.getByRole('button', { name: /开始扫描/ }))

    await waitFor(() => {
      expect(screen.getByText(/请求失败/)).toBeInTheDocument()
    }, { timeout: 15000 })

    server.resetHandlers()

    await userEvent.click(screen.getByRole('button', { name: /重试/ }))

    await waitFor(() => {
      expect(screen.getByText('OKX:BTC-USDT-SWAP')).toBeInTheDocument()
    }, { timeout: 10000 })
  })
})
