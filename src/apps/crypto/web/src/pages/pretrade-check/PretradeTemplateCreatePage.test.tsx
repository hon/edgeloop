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

  it('默认有一个空检查项', () => {
    renderCreate()
    expect(screen.getByPlaceholderText('检查项名称')).toBeInTheDocument()
  })

  it('添加检查项按钮可用', async () => {
    renderCreate()
    const btn = screen.getByText('添加检查项')
    expect(btn).toBeInTheDocument()
    await userEvent.click(btn)
    const inputs = screen.getAllByPlaceholderText('检查项名称')
    expect(inputs).toHaveLength(2)
  })

  it('打分类有评分选项编辑器', async () => {
    renderCreate()
    const addBtn = screen.getByText('添加检查项')
    await userEvent.click(addBtn)
    const typeSelects = screen.getAllByRole('combobox')
    await userEvent.selectOptions(typeSelects[1], 'score')
    expect(screen.getByText('评分选项')).toBeInTheDocument()
    expect(screen.getByText('+ 添加打分项')).toBeInTheDocument()
  })

  it('删除按钮删除检查项', async () => {
    renderCreate()
    // 先加一个再删
    const addBtn = screen.getByText('添加检查项')
    await userEvent.click(addBtn)
    expect(screen.getAllByPlaceholderText('检查项名称')).toHaveLength(2)

    const deleteBtns = screen.getAllByRole('button', { name: '' }).filter(b => b.innerHTML.includes('Trash2') || b.querySelector('svg'))
    // fallback: just click the last "删除" text if exists
    if (deleteBtns.length === 0) {
      // Try looking for delete buttons differently - the Trash2 icon button
      const allButtons = screen.getAllByRole('button')
      // The delete button is typically the last button in each item row
      await userEvent.click(allButtons[allButtons.length - 3]) // submit, cancel, and the delete buttons
    } else {
      await userEvent.click(deleteBtns[0])
    }
    expect(screen.getAllByPlaceholderText('检查项名称')).toHaveLength(1)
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
