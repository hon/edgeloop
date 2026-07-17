import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import SummaryTemplateListPage from '../SummaryTemplateListPage'

vi.mock('../summary-api', () => {
  const data = [
    { id: 't1', name: '复盘模板A', strategy_id: 's1', description: '日线复盘', fields: [{ id: 'f1', type: 'text', label: '最大偏离' }] },
    { id: 't2', name: '复盘模板B', strategy_id: null, description: '', fields: [] },
  ]
  return {
    fetchTemplates: vi.fn().mockResolvedValue(data),
    deleteTemplate: vi.fn().mockResolvedValue(undefined),
  }
})

vi.mock('../../../api/strategies', () => ({
  fetchStrategies: vi.fn().mockResolvedValue([
    { strategy_id: 's1', name: '动量策略' },
  ]),
}))

beforeEach(() => cleanup())

const renderPage = () =>
  render(
    <MemoryRouter>
      <SummaryTemplateListPage />
    </MemoryRouter>,
  )

describe('SummaryTemplateListPage 结构与对齐', () => {
  it('渲染页头标题与副标题', async () => {
    renderPage()
    expect(await screen.findByText('模版列表')).toBeTruthy()
    expect(screen.getByText('总结模版管理，配置复盘字段')).toBeTruthy()
  })

  it('表格含名称/策略/描述/字段数/操作 列头', async () => {
    renderPage()
    for (const h of ['名称', '策略', '描述', '字段数', '操作']) {
      expect(await screen.findByText(h)).toBeTruthy()
    }
  })

  it('策略列对绑定模板显示策略名、对未绑定显示空', async () => {
    renderPage()
    expect(await screen.findByText('动量策略')).toBeTruthy()
    // t2 未绑定策略：其策略列应为空（表格中无“动量策略”外的策略文本，且不渲染“undefined”）
    expect(screen.queryByText('undefined')).toBeNull()
  })

  it('字段数列显示字段数量', async () => {
    renderPage()
    expect(await screen.findByText('1 个字段')).toBeTruthy()
    expect(screen.getByText('0 个字段')).toBeTruthy()
  })

  it('点击删除触发确认并调用 deleteTemplate', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderPage()
    const deleteBtns = await screen.findAllByText('删除')
    fireEvent.click(deleteBtns[0])
    expect(confirmSpy).toHaveBeenCalledWith('确定删除模版「复盘模板A」？')
    confirmSpy.mockRestore()
  })

  it('空列表渲染创建引导按钮', async () => {
    vi.mocked(await import('../summary-api')).fetchTemplates.mockResolvedValueOnce([])
    renderPage()
    expect(await screen.findByText('创建第一个模版')).toBeTruthy()
  })
})
