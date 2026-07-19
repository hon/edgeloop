import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import SummaryListPage from '../SummaryListPage'

vi.mock('../summary-api', () => {
  const summaries = [
    { id: 'sum-001', round_trip_id: 'rt-1', template_id: 't1', answers: {}, created_at: '2026-07-19T10:00:00Z' },
    { id: 'sum-002', round_trip_id: 'rt-2', template_id: 't2', answers: {}, created_at: '2026-07-19T11:00:00Z' },
  ]
  const templates = [
    { id: 't1', name: '复盘模板A', strategy_id: 's1', description: '', fields: [] },
    { id: 't2', name: '复盘模板B', strategy_id: null, description: '', fields: [] },
  ]
  const roundTrips = [
    { id: 'rt-1', symbol: 'VIRTUAL-USDT', instrument_name: 'VIRTUAL/USDT 永续', side: 'long', net_pnl: '12.5', status: 'closed' },
    { id: 'rt-2', symbol: 'BTC-USDT', instrument_name: 'BTC/USDT 永续', side: 'short', net_pnl: '-3.2', status: 'closed' },
  ]
  return {
    fetchSummaries: vi.fn().mockResolvedValue(summaries),
    fetchTemplates: vi.fn().mockResolvedValue(templates),
    fetchRoundTrips: vi.fn().mockResolvedValue(roundTrips),
  }
})

beforeEach(() => cleanup())

const renderPage = () =>
  render(
    <MemoryRouter>
      <SummaryListPage />
    </MemoryRouter>,
  )

describe('SummaryListPage 表格渲染', () => {
  it('以 GridEngine TableView 渲染，列头含 标的/模板名/提交时间/操作', async () => {
    renderPage()
    for (const h of ['标的', '模板名', '提交时间', '操作']) {
      expect(await screen.findByText(h)).toBeTruthy()
    }
  })

  it('标的列显示关联到的标的名 + 标的id（对齐 ledger 页格式）', async () => {
    renderPage()
    // 标的名
    expect(await screen.findByText('VIRTUAL/USDT 永续')).toBeTruthy()
    expect(await screen.findByText('BTC/USDT 永续')).toBeTruthy()
    // 标的id（等宽小字，仍在 DOM 中）
    expect(await screen.findByText('VIRTUAL-USDT')).toBeTruthy()
    expect(await screen.findByText('BTC-USDT')).toBeTruthy()
  })
})

describe('SummaryListPage URL 约定', () => {
  it('“写总结”按钮链接到 /summary/create（新建范式）', async () => {
    renderPage()
    const link = await screen.findByText('写总结')
    expect(link.getAttribute('href')).toBe('/summary/create')
  })

  it('每行“查看/编辑”链接到 /summary/:id 与 /summary/:id/edit（path segment 范式）', async () => {
    renderPage()
    const viewLinks = await screen.findAllByText('查看')
    const editLinks = await screen.findAllByText('编辑')
    expect(viewLinks).toHaveLength(2)
    expect(editLinks).toHaveLength(2)
    // 查看 → /summary/:id
    expect(viewLinks[0].getAttribute('href')).toBe('/summary/sum-001')
    expect(viewLinks[1].getAttribute('href')).toBe('/summary/sum-002')
    // 编辑 → /summary/:id/edit，非 query param
    for (const el of editLinks) {
      const href = el.getAttribute('href')
      expect(href).toMatch(/^\/summary\/.+\/edit$/)
      expect(href).not.toContain('summaryId=')
    }
    expect(editLinks[0].getAttribute('href')).toBe('/summary/sum-001/edit')
    expect(editLinks[1].getAttribute('href')).toBe('/summary/sum-002/edit')
  })
})

