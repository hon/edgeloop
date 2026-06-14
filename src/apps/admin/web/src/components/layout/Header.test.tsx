import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { Header } from './Header'

afterEach(() => cleanup())

describe('Header', () => {
  it('渲染标题', () => {
    render(<Header title="同步总览" />)
    expect(screen.getByText('同步总览')).toBeDefined()
  })

  it('渲染状态指示（ok）', () => {
    render(<Header title="测试" status="ok" statusText="系统正常" />)
    expect(screen.getByText('系统正常')).toBeDefined()
  })

  it('渲染状态指示（degraded）', () => {
    render(<Header title="测试" status="degraded" statusText="部分降级" />)
    expect(screen.getByText('部分降级')).toBeDefined()
  })
})
