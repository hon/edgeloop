import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Sidebar } from './Sidebar'

afterEach(() => cleanup())

const NAV_ITEMS = [
  { key: 'overview', label: '总览', icon: '📊' },
  { key: 'sync', label: '同步', icon: '🔄' },
  { key: 'config', label: '配置', icon: '⚙️' },
  { key: 'logs', label: '日志', icon: '📋' },
]

describe('Sidebar', () => {
  it('渲染所有导航项', () => {
    render(<Sidebar items={NAV_ITEMS} activeKey="overview" onNavigate={() => {}} />)
    expect(screen.getByText('总览')).toBeDefined()
    expect(screen.getByText('同步')).toBeDefined()
    expect(screen.getByText('配置')).toBeDefined()
    expect(screen.getByText('日志')).toBeDefined()
  })

  it('渲染 Logo 标题', () => {
    render(<Sidebar items={NAV_ITEMS} activeKey="overview" onNavigate={() => {}} />)
    expect(screen.getByText('⚙️ 管理后台')).toBeDefined()
  })

  it('点击导航项触发 onNavigate', async () => {
    const onNavigate = vi.fn()
    render(<Sidebar items={NAV_ITEMS} activeKey="overview" onNavigate={onNavigate} />)
    await userEvent.click(screen.getByText('同步'))
    expect(onNavigate).toHaveBeenCalledWith('sync')
  })
})
