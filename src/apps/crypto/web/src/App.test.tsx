import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import RoutesConfig from './RoutesConfig'

describe('App 路由', () => {
  it('首页显示导航链接', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <RoutesConfig />
      </MemoryRouter>,
    )
    expect(screen.getByText(/市场扫描/)).toBeInTheDocument()
  })

  it('未知路径重定向到 /scanner', () => {
    render(
      <MemoryRouter initialEntries={['/unknown']}>
        <RoutesConfig />
      </MemoryRouter>,
    )
    expect(screen.getByText('数字货币 Scanner')).toBeInTheDocument()
  })
})
