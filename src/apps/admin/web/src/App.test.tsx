import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { server } from './test/mocks/server'
import { isAuthenticated } from './auth/token'
import Login from './pages/Login'
import App from './App'

beforeEach(() => {
  window.location.hash = '#/overview'
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.__syncRunning = false
  vi.restoreAllMocks()
})

function renderApp() {
  return render(
    <HashRouter>
      <App />
    </HashRouter>,
  )
}

/** 与 main.tsx 一致的路由结构（含 AuthGuard），用于验证登出后确实跳到登录页 */
function renderRoutedApp() {
  return render(
    <HashRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/*"
          element={
            isAuthenticated() ? <App /> : <Navigate to="/login" replace />
          }
        />
      </Routes>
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

  it('顶栏显示当前用户名', () => {
    localStorage.setItem('edgeloop_token', 'fake-token')
    localStorage.setItem('edgeloop_username', 'admin')
    renderApp()
    expect(screen.getByText('admin')).toBeDefined()
  })

  it('点击退出清除本地凭据并跳转登录页', async () => {
    localStorage.setItem('edgeloop_token', 'fake-token')
    localStorage.setItem('edgeloop_username', 'admin')
    renderRoutedApp()
    await userEvent.click(screen.getByRole('button', { name: '退出' }))
    await screen.findByText('EdgeLoop Admin')
    expect(localStorage.getItem('edgeloop_token')).toBeNull()
    expect(localStorage.getItem('edgeloop_username')).toBeNull()
  })

  it('同步进行中点击退出：取消确认则不退出', async () => {
    localStorage.setItem('edgeloop_token', 'fake-token')
    localStorage.setItem('edgeloop_username', 'admin')
    window.__syncRunning = true
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderRoutedApp()
    await userEvent.click(screen.getByRole('button', { name: '退出' }))
    expect(localStorage.getItem('edgeloop_token')).toBe('fake-token')
    expect(screen.getByRole('button', { name: '退出' })).toBeDefined()
  })

  it('同步进行中点击退出：确认后继续退出', async () => {
    localStorage.setItem('edgeloop_token', 'fake-token')
    window.__syncRunning = true
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderRoutedApp()
    await userEvent.click(screen.getByRole('button', { name: '退出' }))
    await screen.findByText('EdgeLoop Admin')
    expect(localStorage.getItem('edgeloop_token')).toBeNull()
  })

  it('退出接口失败仍完成本地登出', async () => {
    let called = false
    server.use(
      http.post('/auth/logout', () => {
        called = true
        return HttpResponse.error()
      }),
    )
    localStorage.setItem('edgeloop_token', 'fake-token')
    localStorage.setItem('edgeloop_username', 'admin')
    renderRoutedApp()
    await userEvent.click(screen.getByRole('button', { name: '退出' }))
    await screen.findByText('EdgeLoop Admin')
    expect(called).toBe(true)
    expect(localStorage.getItem('edgeloop_token')).toBeNull()
    expect(localStorage.getItem('edgeloop_username')).toBeNull()
  })

  it('退出时发起 POST /auth/logout 请求', async () => {
    let called = false
    server.use(
      http.post('/auth/logout', () => {
        called = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    localStorage.setItem('edgeloop_token', 'fake-token')
    renderRoutedApp()
    await userEvent.click(screen.getByRole('button', { name: '退出' }))
    await waitFor(() => expect(called).toBe(true))
  })
})
