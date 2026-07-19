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
  return {
    fetchSummaries: vi.fn().mockResolvedValue(summaries),
    fetchTemplates: vi.fn().mockResolvedValue(templates),
  }
})

beforeEach(() => cleanup())

const renderPage = () =>
  render(
    <MemoryRouter>
      <SummaryListPage />
    </MemoryRouter>,
  )

describe('SummaryListPage URL 约定', () => {
  it('“写总结”按钮链接到 /summary/create（新建范式）', async () => {
    renderPage()
    const link = await screen.findByText('写总结')
    expect(link.getAttribute('href')).toBe('/summary/create')
  })

  it('每行“编辑”链接到 /summary/:id/edit（path segment 范式，非 query param）', async () => {
    renderPage()
    const editLinks = await screen.findAllByText('编辑')
    // 两行总结 → 两个编辑链接
    expect(editLinks).toHaveLength(2)
    for (const el of editLinks) {
      const href = el.getAttribute('href')
      expect(href).toMatch(/^\/summary\/.+\/edit$/)
      expect(href).not.toContain('summaryId=')
    }
    // 具体 id 钉死
    expect(editLinks[0].getAttribute('href')).toBe('/summary/sum-001/edit')
    expect(editLinks[1].getAttribute('href')).toBe('/summary/sum-002/edit')
  })
})
