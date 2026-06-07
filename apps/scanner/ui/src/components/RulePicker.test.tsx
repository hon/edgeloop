import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import RulePicker from './RulePicker'

const mockRules = [
  { id: 'rsi', name: 'RSI', description: '相对强弱指标' },
  { id: 'macd', name: 'MACD', description: '指数平滑异同平均' },
]

afterEach(() => cleanup())

describe('RulePicker', () => {
  it('渲染规则列表', () => {
    render(
      <RulePicker
        rules={mockRules}
        selected=""
        onSelect={() => {}}
        loading={false}
      />,
    )
    expect(screen.getByText('RSI')).toBeInTheDocument()
    expect(screen.getByText('MACD')).toBeInTheDocument()
  })

  it('加载态显示加载提示', () => {
    render(
      <RulePicker
        rules={[]}
        selected=""
        onSelect={() => {}}
        loading={true}
      />,
    )
    expect(screen.getByText('加载规则中...')).toBeInTheDocument()
    expect(screen.queryByText('RSI')).not.toBeInTheDocument()
  })

  it('选中规则标记为 selected', () => {
    const { container } = render(
      <RulePicker
        rules={mockRules}
        selected="rsi"
        onSelect={() => {}}
        loading={false}
      />,
    )
    const selectedItem = container.querySelector('.rule-item.selected')
    expect(selectedItem).toHaveTextContent('RSI')
  })

  it('点击规则触发 onSelect', async () => {
    const onSelect = vi.fn()
    render(
      <RulePicker
        rules={mockRules}
        selected=""
        onSelect={onSelect}
        loading={false}
      />,
    )
    await userEvent.click(screen.getByText('MACD'))
    expect(onSelect).toHaveBeenCalledWith('macd')
  })
})
