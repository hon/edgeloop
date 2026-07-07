import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { server } from '../../test/mocks/server'
import { errorHandlers } from '../../test/mocks/handlers'
import PretradeCheckDetailPage from './PretradeCheckDetailPage'

afterEach(() => cleanup())

const renderDetail = (id: string) =>
  render(
    <MemoryRouter initialEntries={[`/pretrade-check/checks/${id}`]}>
      <Routes>
        <Route path="/pretrade-check/checks/:id" element={<PretradeCheckDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )

describe('PretradeCheckDetailPage', () => {
  it('显示通过状态标签', async () => {
    renderDetail('chk-1')
    expect(await screen.findByText('通过')).toBeInTheDocument()
  })

  it('未通过记录显示失败状态', async () => {
    renderDetail('chk-2')
    expect(await screen.findByText('未通过')).toBeInTheDocument()
  })

  it('显示综合评分', async () => {
    renderDetail('chk-1')
    expect(await screen.findByText('82')).toBeInTheDocument()
  })

  it('显示检查项明细', async () => {
    renderDetail('chk-1')
    expect(await screen.findByText('账户余额充足')).toBeInTheDocument()
    expect(await screen.findByText('✓ 通过')).toBeInTheDocument()
  })

  it('显示打分项结果', async () => {
    renderDetail('chk-1')
    expect(await screen.findByText('82 分')).toBeInTheDocument()
  })

  it('概览卡片显示通过/总检查数', async () => {
    renderDetail('chk-1')
    expect(await screen.findByText('1/1')).toBeInTheDocument()
  })

  it('记录不存在时显示错误', async () => {
    renderDetail('notfound')
    expect(await screen.findByText('检查记录不存在')).toBeInTheDocument()
  })

  it('返回链接有效', async () => {
    renderDetail('chk-1')
    const backLink = await screen.findByText('← 返回')
    expect(backLink).toHaveAttribute('href', '/pretrade-check/checks')
  })
})
