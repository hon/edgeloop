import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HashRouter } from 'react-router-dom'
import App from './App'

afterEach(() => cleanup())

function renderApp() {
  return render(
    <HashRouter>
      <App />
    </HashRouter>,
  )
}

describe('App', () => {
  it('默认渲染总览页面', () => {
    renderApp()
    // 左侧导航
    expect(screen.getByText('⚙️ 管理后台')).toBeDefined()
    // "数据同步" 在导航菜单和 Header 中各出现一次
    expect(screen.getAllByText('数据同步')).toHaveLength(2)
    // 总览内容
    expect(screen.getByText('快速同步')).toBeDefined()
  })

  it('导航到配置页面', async () => {
    renderApp()
    await userEvent.click(screen.getByText('配置'))
    expect(screen.getByText('配置管理')).toBeDefined()
    expect(screen.getByText('同步配置 — sync.config.json')).toBeDefined()
  })

  it('导航到日志页面', async () => {
    renderApp()
    await userEvent.click(screen.getByText('日志'))
    expect(screen.getByText('日志查看')).toBeDefined()
    expect(screen.getByText('选择日志文件查看')).toBeDefined()
  })

  it('导航到同步详情页面', async () => {
    renderApp()
    await userEvent.click(screen.getByText('同步'))
    expect(screen.getByText('同步详情')).toBeDefined()
  })
})
