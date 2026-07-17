import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import SummaryTemplateEditorPage from '../SummaryTemplateEditorPage'

// mock API 层，避免真实 fetch
vi.mock('../summary-api', () => ({
  fetchTemplate: vi.fn(),
  createTemplate: vi.fn().mockResolvedValue({ id: 't1', name: '测试', fields: [] }),
  updateTemplate: vi.fn().mockResolvedValue({ id: 't1', name: '测试', fields: [] }),
}))

beforeEach(() => cleanup())

const renderPage = () =>
  render(
    <MemoryRouter>
      <SummaryTemplateEditorPage />
    </MemoryRouter>,
  )

describe('SummaryTemplateEditorPage 必填校验', () => {
  it('模板名与字段 label 为空时保存按钮禁用', () => {
    renderPage()
    const saveBtn = screen.getByText('保存模板') as HTMLButtonElement
    expect(saveBtn.disabled).toBe(true)
  })

  it('填入模板名与一个字段 label 后保存按钮启用', () => {
    renderPage()
    fireEvent.click(screen.getByText('+ 添加字段'))
    fireEvent.change(screen.getByPlaceholderText('模板名称 *'), { target: { value: '复盘模板' } })
    fireEvent.change(screen.getByPlaceholderText('字段名 *'), { target: { value: '最大偏离' } })
    const saveBtn = screen.getByText('保存模板') as HTMLButtonElement
    expect(saveBtn.disabled).toBe(false)
  })

  it('添加字段按钮增加字段行', () => {
    renderPage()
    expect(screen.queryByPlaceholderText('字段名 *')).toBeNull()
    fireEvent.click(screen.getByText('+ 添加字段'))
    expect(screen.getByPlaceholderText('字段名 *')).toBeTruthy()
  })
})
