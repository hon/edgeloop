import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { server } from './test/mocks/server'
import { errorHandlers } from './test/mocks/handlers'

afterEach(() => cleanup())

describe('App 集成测试', () => {
  it('首次加载时获取规则列表并渲染', async () => {
    render(<App />)
    await waitFor(() => {
      expect(screen.getByText('RSI')).toBeInTheDocument()
    })
    expect(screen.getByText('MACD')).toBeInTheDocument()
    expect(screen.getByText('布林带')).toBeInTheDocument()
  })

  it('完整流程：选市场 → 选规则 → 扫描 → 显示结果', async () => {
    render(<App />)
    await screen.findByText('RSI')

    await userEvent.click(screen.getByText('OKX 永续合约'))
    await userEvent.click(screen.getByText('MACD'))
    await userEvent.click(screen.getByText('RSI'))
await userEvent.click(screen.getByRole('button', { name: /开始扫描/ }))

    // 应该先看到进度条
    await waitFor(() => {
      expect(screen.getByRole('progressbar')).toBeInTheDocument()
    })

    // 扫描完成后看到结果
    await waitFor(() => {
      expect(screen.getByText('ALPACA:BTC/USD')).toBeInTheDocument()
    })
    expect(screen.getByText('触发信号')).toBeInTheDocument()
  })

  it('API 报错时显示错误信息', async () => {
    const { server } = await import('./test/mocks/server')
    const { errorHandlers } = await import('./test/mocks/handlers')
    server.use(...errorHandlers.rules500)
    render(<App />)
    await waitFor(() => {
      expect(screen.getByText(/请求失败/)).toBeInTheDocument()
    }, { timeout: 5000 })
  })

  it('扫描结果为空时不显示结果', async () => {
    const { server } = await import('./test/mocks/server')
    const { errorHandlers } = await import('./test/mocks/handlers')
    render(<App />)
    await screen.findByText('RSI')

    server.use(...errorHandlers.emptyScanStream)
    await userEvent.click(screen.getByText('RSI'))
await userEvent.click(screen.getByRole('button', { name: /开始扫描/ }))

    await waitFor(() => {
      expect(screen.queryByText('ALPACA:BTC/USD')).not.toBeInTheDocument()
    })
  })
})

describe('App retry', () => {
  it('扫描失败后显示错误信息和重试按钮', async () => {
    server.use(...errorHandlers.scanStream500)

    render(<App />)
    await screen.findByText('RSI')
    await userEvent.click(screen.getByText('RSI'))
await userEvent.click(screen.getByRole('button', { name: /开始扫描/ }))

    // 等待所有重试耗尽（withRetry 1s+2s + useApiCall 200ms+400ms，约 10s）
    await waitFor(() => {
      expect(screen.getByText(/请求失败/)).toBeInTheDocument()
    }, { timeout: 15000 })
    expect(screen.getByRole('button', { name: /重试/ })).toBeInTheDocument()

    server.resetHandlers()
  })

  it('点击重试按钮后重新扫描', async () => {
    server.use(...errorHandlers.scanStream500)

    render(<App />)
    await screen.findByText('RSI')
    await userEvent.click(screen.getByText('RSI'))
await userEvent.click(screen.getByRole('button', { name: /开始扫描/ }))

    // 等待错误出现
    await waitFor(() => {
      expect(screen.getByText(/请求失败/)).toBeInTheDocument()
    }, { timeout: 15000 })

    // 恢复 handler，使重试成功
    server.resetHandlers()

    await userEvent.click(screen.getByRole('button', { name: /重试/ }))

    // 等待扫描成功
    await waitFor(() => {
      expect(screen.getByText('ALPACA:BTC/USD')).toBeInTheDocument()
    }, { timeout: 10000 })
  })
})
