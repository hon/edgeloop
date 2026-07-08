import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import PretradeCheckFormPage from './PretradeCheckFormPage'

afterEach(() => cleanup())

// 模拟 API 模块
vi.mock('./pretrade-api', () => ({
  fetchTemplates: vi.fn().mockResolvedValue([
    {
      id: 'tmpl-1',
      name: 'BTC 永续开仓检查',
      description: 'BTC 永续合约开仓前的标准检查模版',
      suggestions: [
        { label: '强烈建议开仓', score: 80, description: '所有条件均达标，趋势强劲' },
        { label: '谨慎开仓', score: 60, description: '多数条件满足，注意风险' },
      ],
      items: [
        { id: 'c1', type: 'check', label: '账户余额充足', description: '账户 USDT 余额是否足够开仓', required: true },
        { id: 'c2', type: 'check', label: '市场深度正常', description: '买卖盘口深度是否充足', category: '标的条件' },
        { id: 's1', type: 'score', label: '趋势强度评分', description: '多周期趋势一致性评估', options: [
          { label: '强', value: 100 }, { label: '中', value: 60 }, { label: '弱', value: 20 },
        ]},
      ],
      created_at: Date.now() - 86400000 * 7,
      updated_at: Date.now() - 86400000,
    },
    {
      id: 'tmpl-2',
      name: 'ETH 网格交易检查',
      description: 'ETH 网格交易启动前的检查模版',
      suggestions: [],
      items: [],
      created_at: Date.now() - 86400000 * 3,
      updated_at: Date.now() - 86400000,
    },
  ]),
  fetchTemplate: vi.fn().mockImplementation((id: string) => {
    const templates: Record<string, unknown> = {
      'tmpl-1': {
        id: 'tmpl-1',
        name: 'BTC 永续开仓检查',
        description: 'BTC 永续合约开仓前的标准检查模版',
        suggestions: [
          { label: '强烈建议开仓', score: 80, description: '所有条件均达标，趋势强劲' },
          { label: '谨慎开仓', score: 60, description: '多数条件满足，注意风险' },
        ],
        items: [
          { id: 'c1', type: 'check', label: '账户余额充足', description: '账户 USDT 余额是否足够开仓', required: true },
          { id: 'c2', type: 'check', label: '市场深度正常', description: '买卖盘口深度是否充足', category: '标的条件' },
          { id: 's1', type: 'score', label: '趋势强度评分', description: '多周期趋势一致性评估', options: [
            { label: '强', value: 100 }, { label: '中', value: 60 }, { label: '弱', value: 20 },
          ]},
        ],
        created_at: Date.now() - 86400000 * 7,
        updated_at: Date.now() - 86400000,
      },
    }
    const t = templates[id]
    if (!t) throw new Error('请求失败: 404')
    return Promise.resolve(t)
  }),
  fetchCheck: vi.fn().mockImplementation((id: string) => {
    if (id === 'chk-edit') {
      return Promise.resolve({
        id: 'chk-edit',
        template_id: 'tmpl-1',
        instrument_id: 'BTCUSDT',
        template: { name: 'BTC 永续开仓检查' },
        answers: [
          { item_id: 'c1', type: 'check', label: '账户余额充足', checked: true },
          { item_id: 'c2', type: 'check', label: '市场深度正常', checked: false },
          { item_id: 's1', type: 'score', label: '趋势强度评分', checked: true, score_value: 60 },
        ],
        status: 'passed',
        score: 53,
        note: '测试备注',
        checked_at: Date.now() - 3600000,
        created_at: Date.now() - 3600000,
      })
    }
    return Promise.reject(new Error('请求失败: 404'))
  }),
  createCheck: vi.fn().mockResolvedValue({ id: 'chk-new' }),
  updateCheck: vi.fn().mockResolvedValue({ id: 'chk-edit' }),
}))

const renderCreatePage = () =>
  render(
    <MemoryRouter initialEntries={['/pretrade-check/checks/create']}>
      <Routes>
        <Route path="/pretrade-check/checks/create" element={<PretradeCheckFormPage />} />
      </Routes>
    </MemoryRouter>,
  )

const renderEditPage = (id: string) =>
  render(
    <MemoryRouter initialEntries={[`/pretrade-check/checks/${id}/edit`]}>
      <Routes>
        <Route path="/pretrade-check/checks/:id/edit" element={<PretradeCheckFormPage />} />
      </Routes>
    </MemoryRouter>,
  )

describe('PretradeCheckFormPage — 创建模式', () => {
  it('页面标题正确', () => {
    renderCreatePage()
    expect(screen.getByText('新建检查表')).toBeInTheDocument()
  })

  it('加载模版列表供选择', async () => {
    renderCreatePage()
    await waitFor(() => {
      expect(screen.getByText('BTC 永续开仓检查')).toBeInTheDocument()
    })
  })

  it('选择模版后渲染检查项', async () => {
    renderCreatePage()
    const select = await screen.findByRole('combobox')
    await userEvent.selectOptions(select, 'tmpl-1')
    await waitFor(() => {
      expect(screen.getByText('账户余额充足')).toBeInTheDocument()
      expect(screen.getByText('趋势强度评分')).toBeInTheDocument()
    })
  })

  it('勾选检查项后切换状态', async () => {
    renderCreatePage()
    const select = await screen.findByRole('combobox')
    await userEvent.selectOptions(select, 'tmpl-1')
    const btns = await screen.findAllByText('未通过')
    expect(btns.length).toBeGreaterThanOrEqual(2)
    await userEvent.click(btns[0])
    await waitFor(() => {
      expect(screen.getByText('已通过')).toBeInTheDocument()
    })
  })

  it('显示综合评分', async () => {
    renderCreatePage()
    const select = await screen.findByRole('combobox')
    await userEvent.selectOptions(select, 'tmpl-1')
    await waitFor(() => {
      const scores = screen.getAllByText(/\/100/)
      expect(scores.length).toBeGreaterThanOrEqual(1)
    })
  })
})

describe('PretradeCheckFormPage — 编辑模式', () => {
  it('页面标题正确', async () => {
    renderEditPage('chk-edit')
    await waitFor(() => {
      expect(screen.getByText('编辑检查表')).toBeInTheDocument()
    })
  })

  it('加载已有检查记录并预填数据', async () => {
    renderEditPage('chk-edit')
    await waitFor(() => {
      const matches = screen.getAllByText('BTC 永续开仓检查')
      expect(matches.length).toBeGreaterThanOrEqual(1)
      expect(screen.getByDisplayValue('BTCUSDT')).toBeInTheDocument()
    })
  })

  it('预填的勾选题显示正确状态', async () => {
    renderEditPage('chk-edit')
    await waitFor(() => {
      // c1 为已通过
      const passed = screen.getAllByText('已通过')
      expect(passed.length).toBeGreaterThanOrEqual(1)
    })
  })

  it('记录不存在时显示错误', async () => {
    renderEditPage('notfound')
    await waitFor(() => {
      expect(screen.getByText('检查记录不存在')).toBeInTheDocument()
    })
  })
})

describe('PretradeCheckFormPage — 错误态', () => {
  it('API 失败时显示错误', async () => {
    const { fetchTemplates } = await import('./pretrade-api')
    vi.mocked(fetchTemplates).mockRejectedValueOnce(new Error('网络错误'))
    renderCreatePage()
    await waitFor(() => {
      expect(screen.getByText('加载模版失败')).toBeInTheDocument()
    })
  })
})
