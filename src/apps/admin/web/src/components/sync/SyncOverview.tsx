import { useState, useEffect, useCallback } from 'react'
import { fetchSyncStatus, fetchSyncSources, runSync, fetchSyncHealth } from '../../api/sync'
import { useApiCall } from '../../hooks/useApiCall'
import type { ExchangeSyncSummary, HealthResponse } from '../../types'

/**
 * 同步总览页面。
 *
 * 展示各数据源状态卡片、快速同步操作面板和健康状态。
 */
export function SyncOverview() {
  const [health, setHealth] = useState<HealthResponse | null>(null)

  const statusCall = useApiCall(fetchSyncStatus)
  const sourcesCall = useApiCall(fetchSyncSources)

  const [selectedExchange, setSelectedExchange] = useState('')
  const [fullMode, setFullMode] = useState(false)
  const [syncResult, setSyncResult] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)

  useEffect(() => {
    statusCall.execute()
    sourcesCall.execute()
    fetchSyncHealth().then(setHealth).catch(() => setHealth(null))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleRunSync = useCallback(async () => {
    setSyncing(true)
    setSyncResult(null)
    try {
      const res = await runSync({
        exchange: selectedExchange || undefined,
        full: fullMode,
      })
      const totalRows = res.reports.reduce((s, r) => s + r.totalRowsInserted, 0)
      setSyncResult(`同步完成：${res.reports.length} 个数据源，共插入 ${totalRows} 行，耗时 ${(res.duration / 1000).toFixed(1)}秒`)
      statusCall.execute()
    } catch (err) {
      setSyncResult(`同步失败：${err instanceof Error ? err.message : '未知错误'}`)
    } finally {
      setSyncing(false)
    }
  }, [selectedExchange, fullMode, statusCall])

  const exchanges = statusCall.state.data?.exchanges ?? []
  const sources = sourcesCall.state.data?.sources ?? []

  return (
    <div style={styles.container}>
      {/* 快速同步面板 */}
      <div style={styles.card}>
        <h3 style={styles.cardTitle}>快速同步</h3>
        <div style={styles.row}>
          <label style={styles.label}>
            数据源：
            <select
              value={selectedExchange}
              onChange={e => setSelectedExchange(e.target.value)}
              style={styles.select}
            >
              <option value="">全部</option>
              {sources.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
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
        </div>
        {syncResult && (
          <p style={{ marginTop: '12px', color: syncResult.includes('失败') ? '#f44336' : '#4caf50' }}>
            {syncResult}
          </p>
        )}
      </div>

      {/* 健康指示 */}
      {health && (
        <div style={{ ...styles.card, borderLeft: `4px solid ${health.status === 'ok' ? '#4caf50' : '#ff9800'}` }}>
          <strong>系统状态：</strong>{health.status === 'ok' ? '✅ 正常' : '⚠️ 降级'}
          {typeof health.duckdb === 'string' && <span> | DB: {health.duckdb}</span>}
          {typeof health.config === 'string' && <span> | Config: {health.config}</span>}
        </div>
      )}

      {/* 状态卡片网格 */}
      {statusCall.state.loading && <p>加载中…</p>}
      {statusCall.state.error && <p style={{ color: '#f44336' }}>加载失败：{statusCall.state.error}</p>}

      <div style={styles.grid}>
        {exchanges.map((ex: ExchangeSyncSummary) => (
          <div key={ex.exchange} style={styles.statusCard}>
            <h4 style={styles.exchangeName}>{ex.exchange}</h4>
            <div style={styles.stats}>
              <div>周期：{ex.intervalCount}</div>
              <div>标的：{ex.symbolCount}</div>
              <div>行数：{ex.totalRows.toLocaleString()}</div>
              <div style={{ color: ex.lastSyncTime ? '#4caf50' : '#9e9e9e' }}>
                {ex.lastSyncTime ? `最近同步：${new Date(ex.lastSyncTime).toLocaleString('zh-CN')}` : '未同步'}
              </div>
            </div>
          </div>
        ))}
        {!statusCall.state.loading && exchanges.length === 0 && (
          <p style={{ color: '#999' }}>暂无数据源状态。请先注册数据源并执行同步。</p>
        )}
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: '24px' },
  card: {
    backgroundColor: '#fff',
    border: '1px solid #e0e0e0',
    borderRadius: '8px',
    padding: '20px',
    marginBottom: '16px',
  },
  cardTitle: { margin: '0 0 12px', fontSize: '16px' },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
    flexWrap: 'wrap',
  },
  label: { fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' },
  checkLabel: { fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' },
  select: { padding: '6px 10px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '14px' },
  btn: {
    padding: '8px 20px',
    backgroundColor: '#1976d2',
    color: '#fff',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 600,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
    gap: '16px',
  },
  statusCard: {
    backgroundColor: '#fff',
    border: '1px solid #e0e0e0',
    borderRadius: '8px',
    padding: '16px',
  },
  exchangeName: { margin: '0 0 8px', fontSize: '18px', fontWeight: 600 },
  stats: { display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', color: '#666' },
}
