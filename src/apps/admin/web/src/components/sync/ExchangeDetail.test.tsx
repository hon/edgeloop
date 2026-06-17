/**
 * ExchangeDetail 组件测试 — 智能匹配逻辑
 */
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ExchangeDetail } from '../../components/sync/ExchangeDetail'

// MSW handlers 已通过 setup.ts 配置

describe('ExchangeDetail — 按钮文案实时匹配', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('默认状态显示"开始同步"', async () => {
    render(<ExchangeDetail />)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /开始同步/ })).toBeInTheDocument()
    })
  })

  it('组件正确渲染同步配置面板', async () => {
    render(<ExchangeDetail />)
    // 等待 API 数据加载完成
    await waitFor(() => {
      const label = screen.getByText('数据源：')
      expect(label).toBeInTheDocument()
    }, { timeout: 3000 })
    expect(screen.getByText('同步模式：')).toBeInTheDocument()
    expect(screen.getByText('数据种类：')).toBeInTheDocument()
    expect(screen.getByText('时间周期：')).toBeInTheDocument()
  })

  it('数据源下拉包含选项', async () => {
    render(<ExchangeDetail />)
    await waitFor(() => {
      const select = screen.getByDisplayValue('请选择数据源…')
      expect(select).toBeInTheDocument()
    })
    // 验证下拉有 OKX 选项（由 MSW mock 返回）
    await waitFor(() => {
      const options = screen.getAllByRole('option')
      const values = options.map(o => (o as HTMLOptionElement).value)
      expect(values).toContain('OKX')
    })
  })
})
