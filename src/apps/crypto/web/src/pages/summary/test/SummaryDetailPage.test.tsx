import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import SummaryDetailPage from '../SummaryDetailPage'

// mock API：summary 带旧快照（字段名"旧名"），当前模板已改名（"新名"）
vi.mock('../summary-api', () => ({
  fetchSummary: vi.fn().mockResolvedValue({
    id: 's1',
    round_trip_id: 'rt1',
    template_id: 't1',
    template_snapshot: [{ id: 'f1', type: 'text', label: '旧名' }],
    answers: { f1: '某作答' },
    created_at: '2026-07-17T00:00:00Z',
  }),
  fetchTemplate: vi.fn().mockResolvedValue({
    id: 't1',
    name: '模板',
    fields: [{ id: 'f1', type: 'text', label: '新名' }],
  }),
  fetchRoundTrips: vi.fn().mockResolvedValue([
    { id: 'rt1', symbol: 'BTC-USDT-SWAP', instrument_name: '比特币' },
  ]),
}))

beforeEach(() => cleanup())

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/summary/s1']}>
      <Routes>
        <Route path="/summary/:id" element={<SummaryDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )

describe('SummaryDetailPage 快照防漂移', () => {
  it('详情使用 template_snapshot 的字段名（旧名），不受当前模板影响', async () => {
    renderPage()
    // 快照字段名"旧名"应出现
    await waitFor(() => expect(screen.getByText('旧名')).toBeTruthy())
    // 当前模板字段名"新名"不应出现
    expect(screen.queryByText('新名')).toBeNull()
  })

  it('展示关联标的（symbol + 名称）', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByText('比特币')).toBeTruthy())
    expect(screen.getByText('BTC-USDT-SWAP')).toBeTruthy()
  })
})
