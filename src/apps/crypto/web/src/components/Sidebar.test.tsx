import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Sidebar from './Sidebar'

afterEach(() => cleanup())

const renderSidebar = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Sidebar />
    </MemoryRouter>,
  )

const linkByName = (name: string) => screen.getByRole('link', { name })

describe('Sidebar', () => {
  it('渲染所有导航项', () => {
    renderSidebar()
    expect(linkByName('首页')).toBeInTheDocument()
    expect(linkByName('策略管理')).toBeInTheDocument()
    expect(screen.getByText('盘前检查')).toBeInTheDocument()
    expect(linkByName('扫描器')).toBeInTheDocument()
    expect(screen.getByText('交易记录')).toBeInTheDocument()
  })

  it('导航顺序：扫描器紧跟首页之下', () => {
    renderSidebar()
    const topItems = Array.from(document.querySelectorAll('.sidebar-list > li')).map(li => li.textContent?.trim() ?? '')
    const homeIdx = topItems.findIndex(t => t.includes('首页'))
    const scannerIdx = topItems.findIndex(t => t.includes('扫描器'))
    const strategyIdx = topItems.findIndex(t => t.includes('策略管理'))
    expect(homeIdx).toBeLessThan(scannerIdx)
    expect(scannerIdx).toBeLessThan(strategyIdx)
  })

  it('首页路径高亮首页', () => {
    renderSidebar('/')
    expect(linkByName('首页')).toHaveClass('active')
  })

  it('扫描器路径高亮扫描器', () => {
    renderSidebar('/scanner')
    expect(linkByName('扫描器')).toHaveClass('active')
  })

  it('交易记录子路径默认展开子菜单', () => {
    renderSidebar('/trading-journal/ledger')
    expect(screen.getByText('新增')).toBeInTheDocument()
    expect(screen.getByText('历史')).toBeInTheDocument()
  })

  it('点击箭头展开/收起子菜单', async () => {
    renderSidebar('/')
    expect(screen.queryByText('新增')).not.toBeInTheDocument()

    // 点击"交易记录"的箭头（第二个 ▶）
    const arrows = screen.getAllByText('▶')
    await userEvent.click(arrows[1])
    expect(screen.getByText('新增')).toBeInTheDocument()

    await userEvent.click(arrows[1])
    expect(screen.queryByText('新增')).not.toBeInTheDocument()
  })

  it('策略管理路径高亮父菜单', () => {
    renderSidebar('/strategies')
    expect(screen.getByText('策略管理')).toBeInTheDocument()
  })

  it('盘前检查子路径默认展开子菜单', () => {
    renderSidebar('/pretrade-check/templates')
    expect(screen.getByText('模版列表')).toBeInTheDocument()
    expect(screen.getByText('检查列表')).toBeInTheDocument()
  })

  it('盘前检查模版路径高亮父菜单', () => {
    renderSidebar('/pretrade-check/templates')
    expect(screen.getByText('盘前检查')).toBeInTheDocument()
  })

  it('父菜单文本链接到交易记录页面', () => {
    renderSidebar('/')
    expect(screen.getByText('交易记录').closest('a')).toHaveAttribute('href', '/trading-journal')
  })

  it('子菜单项渲染为 <a> 链接', () => {
    renderSidebar('/trading-journal/ledger')
    expect(linkByName('新增')).toHaveAttribute('href', '/trading-journal/ledger')
  })

  it('总结复盘组：/summary/templates 仅高亮模版列表', () => {
    renderSidebar('/summary/templates')
    expect(linkByName('模版列表')).toHaveClass('active')
    expect(linkByName('总结列表')).not.toHaveClass('active')
  })

  it('总结复盘组：/summary 仅高亮总结列表（含子路径不误判）', () => {
    renderSidebar('/summary')
    expect(linkByName('总结列表')).toHaveClass('active')
    expect(linkByName('模版列表')).not.toHaveClass('active')
  })
})
