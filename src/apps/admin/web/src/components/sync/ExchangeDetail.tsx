import { useState, useEffect, useCallback } from 'react'
import { fetchSyncSources, fetchExchangeStatus, runSync } from '../../api/sync'
import { useApiCall } from '../../hooks/useApiCall'
import type { IntervalSyncStatus } from '../../types'

/**
 * 同步详情页面。
 *
 * 提供交易所选择器、周期状态表格和同步操作面板。
 */
export function ExchangeDetail() {
  const sourcesCall = useApiCall(fetchSyncSources)
  const [selectedExchange, setSelectedExchange] = useState('')
  const [intervals, setIntervals] = useState<IntervalSyncStatus[]>([])
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const [fullMode, setFullMode] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncResult, setSyncResult] = useState<string | null>(null)

  useEffect(() => {
    sourcesCall.execute()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selectedExchange) return
    setLoadingDetail(true)
    setDetailError(null)
    fetchExchangeStatus(selectedExchange)
      .then(res => setIntervals(res.intervals))
      .catch(err => setDetailError(err.message))
      .finally(() => setLoadingDetail(false))
  }, [selectedExchange])

  const handleRunSync = useCallback(async () => {
    if (!selectedExchange) return
    setSyncing(true)
    setSyncResult(null)
    try {
      const res = await runSync({ exchange: selectedExchange, full: fullMode })
      const totalRows = res.reports.reduce((s, r) => s + r.totalRowsInserted, 0)
      setSyncResult(`✅ 完成：${totalRows} 行，${(res.duration / 1000).toFixed(1)}秒`)
      // 刷新详情
      const updated = await fetchExchangeStatus(selectedExchange)
      setIntervals(updated.intervals)
    } catch (err) {
      setSyncResult(`❌ 失败：${err instanceof Error ? err.message : '未知错误'}`)
    } finally {
      setSyncing(false)
    }
  }, [selectedExchange, fullMode])

  const sources = sourcesCall.state.data?.sources ?? []

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.row}>
          <label style={styles.label}>
            数据源：
            <select
              value={selectedExchange}
              onChange={e => setSelectedExchange(e.target.value)}
              style={styles.select}
            >
              <option value="">请选择…</option>
              {sources.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>

          {selectedExchange && (
            <>
              <label style={styles.checkLabel}>
                <input
                  type="checkbox"
                  checked={fullMode}
                  onChange={e => setFullMode(e.target.checked)}
                />
                全量回填
              </label>
              <button
                onClick={handleRunSync}
                disabled={syncing}
                style={styles.btn}
              >
                {syncing ? '⏳ 执行中…' : '▶ 执行同步'}
              </button>
            </>
          )}
        </div>
        {syncResult && (
          <p style={{ marginTop: '12px', color: syncResult.includes('❌') ? '#f44336' : '#4caf50' }}>
            {syncResult}
          </p>
        )}
      </div>

      {loadingDetail && <p>加载详情中…</p>}
      {detailError && <p style={{ color: '#f44336' }}>{detailError}</p>}

      {intervals.length > 0 && (
        <div style={styles.tableCard}>
          <h3 style={styles.cardTitle}>周期状态 — {selectedExchange}</h3>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>周期</th>
                <th style={styles.th}>标的数</th>
                <th style={styles.th}>累计行数</th>
                <th style={styles.th}>最近同步</th>
                <th style={styles.th}>最新数据时间</th>
              </tr>
            </thead>
            <tbody>
              {intervals.map(item => (
                <tr key={item.interval}>
                  <td style={styles.td}>{item.interval}</td>
                  <td style={styles.td}>{item.symbolCount}</td>
                  <td style={styles.td}>{item.totalRows.toLocaleString()}</td>
                  <td style={styles.td}>{item.lastSyncTime ? new Date(item.lastSyncTime).toLocaleString('zh-CN') : '-'}</td>
                  <td style={styles.td}>{item.lastTimestamp ? new Date(item.lastTimestamp).toLocaleString('zh-CN') : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loadingDetail && selectedExchange && intervals.length === 0 && (
        <p style={{ color: '#999' }}>该数据源暂无同步记录。</p>
      )}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: '24px' },
  card: { backgroundColor: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '20px', marginBottom: '16px' },
  tableCard: { backgroundColor: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '20px' },
  cardTitle: { margin: '0 0 12px', fontSize: '16px' },
  row: { display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' },
  label: { fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' },
  checkLabel: { fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' },
  select: { padding: '6px 10px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '14px', minWidth: '150px' },
  btn: { padding: '8px 20px', backgroundColor: '#1976d2', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '14px', fontWeight: 600 },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '13px' },
  th: { textAlign: 'left', padding: '8px 12px', borderBottom: '2px solid #e0e0e0', fontWeight: 600, color: '#555' },
  td: { padding: '8px 12px', borderBottom: '1px solid #f0f0f0' },
}
