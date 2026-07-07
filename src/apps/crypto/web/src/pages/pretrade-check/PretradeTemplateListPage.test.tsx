import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { server } from '../../test/mocks/server'
import { errorHandlers } from '../../test/mocks/handlers'
import PretradeTemplateListPage from './PretradeTemplateListPage'

afterEach(() => cleanup())

const renderPage = () =>
  render(
    <MemoryRouter>
      <PretradeTemplateListPage />
    </MemoryRouter>,
  )

describe('PretradeTemplateListPage', () => {
  it('页面标题正确', async () => {
    renderPage()
    await screen.findByText('模版列表')
  })

  it('有新建模版按钮', async () => {
    renderPage()
    const btn = await screen.findByText('+ 新建模版')
    expect(btn).toHaveAttribute('href', '/pretrade-check/templates/create')
  })

  it('渲染模版列表', async () => {
    renderPage()
    await screen.findByText('BTC 永续开仓检查')
  })

  it('显示检查项数量统计', async () => {
    renderPage()
    await screen.findByText(/1 项勾选/)
    await screen.findByText(/1 项打分/)
  })

  it('编辑按钮链接正确', async () => {
    renderPage()
    const editLink = await screen.findByText('编辑')
    expect(editLink).toHaveAttribute('href', '/pretrade-check/templates/tmpl-1/edit')
  })

  it('API 错误时显示错误信息', async () => {
    server.use(...errorHandlers.pretradeTemplates500)
    renderPage()
    expect(await screen.findByText(/加载失败/)).toBeInTheDocument()
    server.resetHandlers()
  })
})
