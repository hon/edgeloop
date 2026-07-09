import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Routes, Route } from 'react-router-dom'
import PretradeTemplateCreatePage from './PretradeTemplateCreatePage'

afterEach(() => cleanup())

const renderCreate = () =>
  render(
    <MemoryRouter initialEntries={['/pretrade-check/templates/create']}>
      <Routes>
        <Route path="/pretrade-check/templates/create" element={<PretradeTemplateCreatePage />} />
      </Routes>
    </MemoryRouter>,
  )

describe('PretradeTemplateCreatePage', () => {
  it('页面标题显示"新建模版"', () => {
    renderCreate()
    expect(screen.getByText('新建模版')).toBeInTheDocument()
  })

  it('渲染模版名称输入框', () => {
    renderCreate()
    expect(screen.getByPlaceholderText('输入模版名称')).toBeInTheDocument()
  })

  it('渲染描述输入框', () => {
    renderCreate()
    expect(screen.getByPlaceholderText('模版用途说明')).toBeInTheDocument()
  })

  it('默认显示 3 个分类（标的条件、身心条件、外部条件）', () => {
    renderCreate()
    expect(screen.getByDisplayValue('标的条件')).toBeInTheDocument()
    expect(screen.getByDisplayValue('身心条件')).toBeInTheDocument()
    expect(screen.getByDisplayValue('外部条件')).toBeInTheDocument()
  })

  it('每个分类都有添加检查项按钮', () => {
    renderCreate()
    const addBtns = screen.getAllByText('添加检查项')
    expect(addBtns).toHaveLength(3)
  })

  it('点击添加检查项后出现检查项输入框和评分选项', async () => {
    renderCreate()
    const addBtns = screen.getAllByText('添加检查项')
    await userEvent.click(addBtns[0])
    expect(screen.getByPlaceholderText('检查项名称')).toBeInTheDocument()
    expect(screen.getByText('评分选项')).toBeInTheDocument()
    expect(screen.getByDisplayValue('不合格')).toBeInTheDocument()
    expect(screen.getByDisplayValue('合格')).toBeInTheDocument()
  })

  it('建议等级默认显示 4 个等级（A+, A, B, C）', () => {
    renderCreate()
    expect(screen.getByDisplayValue('A+')).toBeInTheDocument()
    expect(screen.getByDisplayValue('A')).toBeInTheDocument()
    expect(screen.getByDisplayValue('B')).toBeInTheDocument()
    expect(screen.getByDisplayValue('C')).toBeInTheDocument()
  })

  it('空名称提交时显示错误', async () => {
    renderCreate()
    const submitBtn = screen.getByText('创建模版')
    await userEvent.click(submitBtn)
    expect(screen.getByText('模版名称不能为空')).toBeInTheDocument()
  })

  it('取消按钮链接正确', () => {
    renderCreate()
    const cancelLink = screen.getByText('取消')
    expect(cancelLink).toHaveAttribute('href', '/pretrade-check/templates')
  })
})
