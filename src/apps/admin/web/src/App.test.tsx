import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

afterEach(() => cleanup())

describe('App', () => {
  it('默认渲染总览页面', () => {
    render(<App />)
    // 应包含左侧导航和总览页面内容
    expect(screen.getByText('⚙️ 管理后台')).toBeDefined()
    expect(screen.getByText('同步总览')).toBeDefined()
    // 快速同步面板
    expect(screen.getByText('快速同步')).toBeDefined()
  })

  it('导航到配置页面', async () => {
    render(<App />)
    await userEvent.click(screen.getByText('配置'))
    expect(screen.getByText('配置管理')).toBeDefined()
    // 应显示配置编辑器
    expect(screen.getByText('同步配置 — sync.config.json')).toBeDefined()
  })

  it('导航到日志页面', async () => {
    render(<App />)
    await userEvent.click(screen.getByText('日志'))
    expect(screen.getByText('日志查看')).toBeDefined()
    expect(screen.getByText('选择日志文件查看')).toBeDefined()
  })

  it('导航到同步详情页面', async () => {
    render(<App />)
    await userEvent.click(screen.getByText('同步'))
    expect(screen.getByText('同步详情')).toBeDefined()
  })
})
