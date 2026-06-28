import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent, screen } from '@testing-library/react'
import RulePicker from './RulePicker'

const mockRules = [
  { id: 'r1', name: '规则一', description: '第一条规则' },
  { id: 'r2', name: '规则二', description: '第二条规则' },
]

const emptyParams = {}
const noopParamChange = () => {}

describe('RulePicker', () => {
  it('should show loading text when loading', () => {
    render(<RulePicker rules={[]} selected={[]} onSelect={() => {}} ruleParams={emptyParams} onParamChange={noopParamChange} loading={true} />)
    expect(screen.getByText('加载规则中...')).toBeInTheDocument()
  })

  it('should show empty text when no rules', () => {
    render(<RulePicker rules={[]} selected={[]} onSelect={() => {}} ruleParams={emptyParams} onParamChange={noopParamChange} loading={false} />)
    expect(screen.getByText('暂无可用规则')).toBeInTheDocument()
  })

  it('should render rules', () => {
    render(<RulePicker rules={mockRules} selected={[]} onSelect={() => {}} ruleParams={emptyParams} onParamChange={noopParamChange} loading={false} />)
    expect(screen.getByText('规则一')).toBeInTheDocument()
    expect(screen.getByText('规则二')).toBeInTheDocument()
  })

  it('should call onSelect with added rule when clicking an unchecked rule', () => {
    const onSelect = vi.fn()
    render(<RulePicker rules={mockRules} selected={[]} onSelect={onSelect} ruleParams={emptyParams} onParamChange={noopParamChange} loading={false} />)

    fireEvent.click(screen.getByText('规则一'))
    expect(onSelect).toHaveBeenCalledWith(['r1'])
  })

  it('should call onSelect with removed rule when clicking a checked rule', () => {
    const onSelect = vi.fn()
    render(<RulePicker rules={mockRules} selected={['r1', 'r2']} onSelect={onSelect} ruleParams={emptyParams} onParamChange={noopParamChange} loading={false} />)

    fireEvent.click(screen.getByText('规则一'))
    expect(onSelect).toHaveBeenCalledWith(['r2'])
  })

  it('should highlight multiple selected rules', () => {
    render(<RulePicker rules={mockRules} selected={['r1', 'r2']} onSelect={() => {}} ruleParams={emptyParams} onParamChange={noopParamChange} loading={false} />)

    const cb1 = screen.getByDisplayValue('r1') as HTMLInputElement
    const cb2 = screen.getByDisplayValue('r2') as HTMLInputElement
    expect(cb1.checked).toBe(true)
    expect(cb2.checked).toBe(true)
  })

  it('should support toggling multiple rules', () => {
    const onSelect = vi.fn()
    render(<RulePicker rules={mockRules} selected={['r1']} onSelect={onSelect} ruleParams={emptyParams} onParamChange={noopParamChange} loading={false} />)

    fireEvent.click(screen.getByText('规则二'))
    expect(onSelect).toHaveBeenCalledWith(['r1', 'r2'])
  })
})
