import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { fetchCheck, type PretradeCheck, type CheckResultItem } from './pretrade-api'
import { formatExchangeTimeStr } from '../../data/exchange-time'

const statusLabel: Record<string, string> = { passed: '通过', failed: '未通过', pending: '待检查' }
const statusColor: Record<string, string> = {
  passed: 'text-[oklch(0.50_0.20_150)] bg-[oklch(0.50_0.20_150/0.1)]',
  failed: 'text-[oklch(0.55_0.23_25)] bg-[oklch(0.55_0.23_25/0.1)]',
  pending: 'text-[var(--muted)] bg-[var(--surface-alt)]',
}

const PretradeCheckDetailPage = () => {
  const { id } = useParams<{ id: string }>()
  const [check, setCheck] = useState<PretradeCheck | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    fetchCheck(id)
      .then(setCheck)
      .catch(() => setError('检查记录不存在'))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return (
      <div className="app">
        <header className="app-header"><h1>检查详情</h1></header>
        <main className="app-main"><p className="text-[var(--muted)]">加载中...</p></main>
      </div>
    )
  }

  if (error || !check) {
    return (
      <div className="app">
        <header className="app-header"><h1>检查详情</h1></header>
        <main className="app-main">
          <p className="text-[oklch(0.55_0.23_25)]">{error || '记录不存在'}</p>
          <Link to="/pretrade-check/checks" className="text-sm text-[oklch(0.55_0.25_280)] hover:underline">返回检查列表</Link>
        </main>
      </div>
    )
  }

  const answers = (Array.isArray(check.answers) ? check.answers : []) as CheckResultItem[]
  const passedCount = answers.filter(i => i.type === 'check' && i.checked).length
  const totalChecks = answers.filter(i => i.type === 'check').length
  const tplName = (check.template as { name?: string })?.name || '—'

  return (
    <div className="app">
      <header className="app-header">
        <div className="flex items-center justify-between">
          <div>
            <h1>检查详情</h1>
            <p className="app-subtitle">{tplName}</p>
          </div>
          <Link to="/pretrade-check/checks" className="px-3 py-2 rounded border border-[var(--border)] text-sm no-underline text-[var(--foreground)] hover:bg-[var(--bg)] transition-colors">← 返回</Link>
        </div>
      </header>
      <main className="app-main">
        {/* 概览卡片 */}
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 w-full flex items-center gap-6">
          <div className="flex flex-col items-center gap-1">
            <span className={`text-sm font-medium px-3 py-1 rounded-full ${statusColor[check.status]}`}>
              {statusLabel[check.status]}
            </span>
          </div>
          {check.score !== undefined && (
            <div className="flex flex-col items-center gap-1">
              <span className={`text-2xl font-bold ${check.score >= 60 ? 'text-[oklch(0.50_0.20_150)]' : 'text-[oklch(0.55_0.23_25)]'}`}>
                {check.score}
              </span>
              <span className="text-[11px] text-[var(--muted)] uppercase tracking-[0.05em]">综合评分</span>
            </div>
          )}
          <div className="flex flex-col items-center gap-1">
            <span className="text-lg font-semibold">{passedCount}/{totalChecks}</span>
            <span className="text-[11px] text-[var(--muted)] uppercase tracking-[0.05em]">通过/总检查</span>
          </div>
          <div className="flex-1 text-right text-xs text-[var(--muted)]">
            检查时间: {formatExchangeTimeStr(check.checked_at)}
          </div>
        </div>

        {/* 检查项详情 */}
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden w-full">
          <div className="px-4 py-3 border-b border-[var(--border)] bg-[var(--bg)] text-sm font-medium">检查项明细</div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-left">
                <th className="px-4 py-2.5 font-semibold text-[var(--muted)] text-[11px] uppercase tracking-[0.05em]">类型</th>
                <th className="px-4 py-2.5 font-semibold text-[var(--muted)] text-[11px] uppercase tracking-[0.05em]">检查项</th>
                <th className="px-4 py-2.5 font-semibold text-[var(--muted)] text-[11px] uppercase tracking-[0.05em]">结果</th>
                <th className="px-4 py-2.5 font-semibold text-[var(--muted)] text-[11px] uppercase tracking-[0.05em]">备注</th>
              </tr>
            </thead>
            <tbody>
              {answers.map((item, idx) => (
                <tr key={idx} className="border-b border-[var(--border)] last:border-0">
                  <td className="px-4 py-2.5">
                    <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${item.type === 'check' ? 'text-[oklch(0.50_0.20_200)] bg-[oklch(0.50_0.20_200/0.1)]' : 'text-[oklch(0.50_0.20_40)] bg-[oklch(0.50_0.20_40/0.1)]'}`}>
                      {item.type === 'check' ? '勾选' : '打分'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-medium">{item.label}</td>
                  <td className="px-4 py-2.5">
                    {item.type === 'check' ? (
                      <span className={item.checked ? 'text-[oklch(0.50_0.20_150)]' : 'text-[oklch(0.55_0.23_25)]'}>
                        {item.checked ? '✓ 通过' : '✗ 未通过'}
                      </span>
                    ) : (
                      <span>{item.score_value !== undefined ? `${item.score_value} 分` : '—'}</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--muted)] text-xs">{item.remark || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 备注 */}
        {check.note && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 w-full">
            <div className="text-xs font-semibold text-[var(--muted)] uppercase tracking-[0.05em] mb-1">备注</div>
            <p className="text-sm">{check.note}</p>
          </div>
        )}
      </main>
    </div>
  )
}

export default PretradeCheckDetailPage
