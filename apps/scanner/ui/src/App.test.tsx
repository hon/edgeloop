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
    await userEvent.click(screen.getByRole('button', { name: /开始扫描/ }))

    await waitFor(() => {
      expect(screen.getByText('ALPACA:BTC/USD')).toBeInTheDocument()
    })
    expect(screen.getByText('触发信号')).toBeInTheDocument()
  })

  it('API 报错时显示错误信息', async () => {
    server.use(...errorHandlers.rules500)
    render(<App />)
    await waitFor(() => {
      expect(screen.getByText(/获取规则列表失败/)).toBeInTheDocument()
    })
  })

  it('扫描结果为空时不显示结果', async () => {
    render(<App />)
    await screen.findByText('RSI')

    server.use(...errorHandlers.emptyScan)
    await userEvent.click(screen.getByRole('button', { name: /开始扫描/ }))

    await waitFor(() => {
      expect(screen.queryByText('ALPACA:BTC/USD')).not.toBeInTheDocument()
    })
  })
})
