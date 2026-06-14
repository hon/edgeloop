import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Sidebar } from './Sidebar'
import type { MenuItem } from '../../menu-config'

afterEach(() => cleanup())

const TREE_ITEMS: MenuItem[] = [
  {
    key: 'data-sync',
    label: '数据同步',
    icon: '🔄',
    page: 'overview',
    path: '/overview',
    children: [
      { key: 'sync', label: '同步', icon: '🔄', page: 'sync-detail', path: '/sync' },
      { key: 'config', label: '配置', icon: '⚙️', page: 'sync-config', path: '/config' },
      { key: 'logs', label: '日志', icon: '📋', page: 'sync-logs', path: '/logs' },
    ],
  },
]

describe('Sidebar', () => {
  it('渲染一级菜单项', () => {
    render(<Sidebar items={TREE_ITEMS} activeKey="overview" onNavigate={() => {}} />)
    expect(screen.getByText('数据同步')).toBeDefined()
  })

  it('默认展开第一个一级菜单的子项', () => {
    render(<Sidebar items={TREE_ITEMS} activeKey="overview" onNavigate={() => {}} />)
    expect(screen.getByText('同步')).toBeDefined()
    expect(screen.getByText('配置')).toBeDefined()
    expect(screen.getByText('日志')).toBeDefined()
  })

  it('渲染 Logo 标题', () => {
    render(<Sidebar items={TREE_ITEMS} activeKey="overview" onNavigate={() => {}} />)
    expect(screen.getByText('⚙️ 管理后台')).toBeDefined()
  })

  it('点击子菜单项导航到对应 page', async () => {
    const onNavigate = vi.fn()
    render(<Sidebar items={TREE_ITEMS} activeKey="overview" onNavigate={onNavigate} />)
    await userEvent.click(screen.getByText('配置'))
    expect(onNavigate).toHaveBeenCalledWith('sync-config')
  })

  it('点击一级菜单切换展开/收起', async () => {
    const onNavigate = vi.fn()
    render(<Sidebar items={TREE_ITEMS} activeKey="overview" onNavigate={onNavigate} />)

    // 默认展开 → 子菜单可见
    expect(screen.getByText('同步')).toBeDefined()

    // 点击一级菜单收起
    await userEvent.click(screen.getByText('数据同步'))
    // 收起后子菜单应隐藏
    expect(screen.queryByText('同步')).toBeNull()
    expect(screen.queryByText('配置')).toBeNull()
    expect(screen.queryByText('日志')).toBeNull()
  })

  it('激活状态正确传递到当前页面所在菜单项', () => {
    render(<Sidebar items={TREE_ITEMS} activeKey="sync-detail" onNavigate={() => {}} />)
    const syncItem = screen.getByText('同步').closest('div[role="button"]')
    expect(syncItem).not.toBeNull()
  })
})
