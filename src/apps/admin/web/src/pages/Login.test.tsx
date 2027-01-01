import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { server } from '../test/mocks/server'
import Login from './Login'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllEnvs()
})

function renderLogin() {
  return render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>,
  )
}

describe('Login', () => {
  it('开发环境预填默认凭据并显示提示', () => {
    renderLogin()
    expect(screen.getByLabelText('用户名')).toHaveValue('admin')
    expect(screen.getByLabelText('密码')).toHaveValue('admin123')
    expect(screen.getByText('开发环境默认账号：admin / admin123')).toBeDefined()
  })

  it('生产构建（DEV=false）不预填也不显示提示', () => {
    vi.stubEnv('DEV', false)
    renderLogin()
    expect(screen.getByLabelText('用户名')).toHaveValue('')
    expect(screen.getByLabelText('密码')).toHaveValue('')
    expect(screen.queryByText('开发环境默认账号：admin / admin123')).toBeNull()
  })

  it('登录成功同时保存 token 与用户名', async () => {
    server.use(
      http.post('/auth/login', () =>
        HttpResponse.json({
          token: 'jwt-token',
          user: { id: 'u1', username: 'admin', role: 'admin' },
        }),
      ),
    )
    renderLogin()
    await userEvent.click(screen.getByRole('button', { name: '登录' }))
    await waitFor(() => expect(localStorage.getItem('edgeloop_token')).toBe('jwt-token'))
    expect(localStorage.getItem('edgeloop_username')).toBe('admin')
  })
})
