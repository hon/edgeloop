import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

  it('渲染当前用户名与退出按钮', () => {
    render(<Header title="测试" username="admin" onLogout={() => {}} />)
    expect(screen.getByText('admin')).toBeDefined()
    expect(screen.getByRole('button', { name: '退出' })).toBeDefined()
  })

  it('点击退出触发 onLogout', async () => {
    const onLogout = vi.fn()
    render(<Header title="测试" username="admin" onLogout={onLogout} />)
    await userEvent.click(screen.getByRole('button', { name: '退出' }))
    expect(onLogout).toHaveBeenCalledTimes(1)
  })

  it('未传 username 时不渲染用户名文本但保留退出按钮', () => {
    render(<Header title="测试" onLogout={() => {}} />)
    expect(screen.queryByText('admin')).toBeNull()
    expect(screen.getByRole('button', { name: '退出' })).toBeDefined()
  })
})
