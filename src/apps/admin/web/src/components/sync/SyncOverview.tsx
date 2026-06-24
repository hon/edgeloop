import { useState, useEffect, useCallback } from 'react'
import { fetchSyncStatus, fetchSyncSources, runSync, fetchSyncHealth } from '../../api/sync'
import { useApiCall } from '@hon/edgeloop/shared-ui'
import type { ExchangeSyncSummary, HealthResponse, IntervalSyncStatus } from '../../types'

/**
 * 解析 K 线周期字符串为毫秒数，用于排序。
 *
 * 支持的格式: {number}{unit}，如 1m、5m、1h、1D。
 *
 * @param interval - K 线周期字符串
 * @returns 周期对应的毫秒数，无法解析时返回 0
 */
function intervalToMs(interval: string): number {
  const m = interval.match(/^(\d+)([smhdwMDW])$/)
  if (!m) return 0
  const num = parseInt(m[1], 10)
  switch (m[2]) {
    case 's': return num * 1000
    case 'm': return num * 60_000
    case 'h': return num * 3_600_000
    case 'd': case 'D': return num * 86_400_000
    case 'w': case 'W': return num * 604_800_000
    case 'M': return num * 2_592_000_000
    default: return 0
  }
}

/**
 * 将毫秒数格式化为可读的时长字符串。
 *
 * @param ms - 毫秒数
 * @returns 格式化后字符串，如 "3小时23分52秒"
 */
function formatDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000)
  const hours = Math.floor(totalSec / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60
  const parts: string[] = []
  if (hours > 0) parts.push(`${hours}小时`)
  if (minutes > 0) parts.push(`${minutes}分`)
  parts.push(`${seconds}秒`)
  return parts.join('')
}

/**
 * 按时间从低到高排序周期列表。
 *
 * @param intervals - 周期字符串数组
 * @returns 排序后的周期数组
 */
function sortIntervals(intervals: string[]): string[] {
  return [...intervals].sort((a, b) => intervalToMs(a) - intervalToMs(b))
}

/**
 * 同步总览页面。
 *
 * 展示各数据源状态卡片、快速同步操作面板和健康状态。
 * 支持点击已同步周期标签切换聚合/单周期视图。
 */
export function SyncOverview() {
  const [health, setHealth] = useState<HealthResponse | null>(null)

  const statusCall = useApiCall(fetchSyncStatus)
  const sourcesCall = useApiCall(fetchSyncSources)

  const [selectedExchange, setSelectedExchange] = useState('')
  const [fullMode, setFullMode] = useState(false)
  const [syncResult, setSyncResult] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)

  /** 各数据源选中的周期（null = 聚合视图） */
  const [selectedIntervals, setSelectedIntervals] = useState<Record<string, string | null>>({})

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
      setSyncResult(`同步完成：${res.reports.length} 个数据源，共插入 ${totalRows} 行，耗时 ${formatDuration(res.duration)}`)
      statusCall.execute()
    } catch (err) {
      setSyncResult(`同步失败：${err instanceof Error ? err.message : '未知错误'}`)
    } finally {
      setSyncing(false)
    }
  }, [selectedExchange, fullMode, statusCall])

  /**
   * 处理周期标签点击：切换选中状态。
   * 已选中 → 取消选中（聚合），未选中 → 选中该周期（单周期）。
   */
  const handleIntervalClick = useCallback((exchange: string, interval: string) => {
    setSelectedIntervals(prev => {
      const current = prev[exchange]
      if (current === interval) {
        return { ...prev, [exchange]: null }
      }
      return { ...prev, [exchange]: interval }
    })
  }, [])

  /**
   * 根据选中状态获取卡片统计数据。
   * - 未选中周期 → 聚合视图（标的、行数、最近同步，不含待同步）
   * - 选中已同步周期 → 该周期视图（含待同步估算）
   * - 选中但无数据 → null（不渲染异常状态）
   */
  function getCardStats(ex: ExchangeSyncSummary): IntervalSyncStatus | null {
    const selected = selectedIntervals[ex.exchange]
    if (!selected) return null
    return ex.intervals.find(i => i.interval === selected) ?? null
  }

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
          {typeof health.database === 'string' && <span> | DB: {health.database} ({health.backend || 'unknown'})</span>}
          {typeof health.config === 'string' && <span> | Config: {health.config}</span>}
        </div>
      )}

      {/* 状态卡片网格 */}
      {statusCall.state.loading && <p>加载中…</p>}
      {statusCall.state.error && <p style={{ color: '#f44336' }}>加载失败：{statusCall.state.error}</p>}

      <div style={styles.grid}>
        {exchanges.map((ex: ExchangeSyncSummary) => {
          const syncedIntervals = sortIntervals(ex.intervals.map(i => i.interval))
          const configuredButNotSynced = sortIntervals(
            ex.configuredIntervals.filter(i => !syncedIntervals.includes(i)),
          )
          const selectedInterval = selectedIntervals[ex.exchange]
          const cardStats = getCardStats(ex)

          return (
            <div key={ex.exchange} style={styles.statusCard}>
              <h4 style={styles.exchangeName}>{ex.exchange}</h4>

              {/* 周期标签条 */}
              {syncedIntervals.length > 0 && (
                <div style={styles.tagRow}>
                  <span style={styles.tagLabel}>已同步：</span>
                  {syncedIntervals.map(interval => (
                    <button
                      key={interval}
                      onClick={() => handleIntervalClick(ex.exchange, interval)}
                      style={{
                        ...styles.tagActive,
                        ...(selectedInterval === interval ? styles.tagSelected : {}),
                      }}
                    >
                      {interval}
                    </button>
                  ))}
                </div>
              )}
              {configuredButNotSynced.length > 0 && (
                <div style={styles.tagRow}>
                  <span style={styles.tagLabel}>未同步：</span>
                  {configuredButNotSynced.map(interval => (
                    <span key={interval} style={styles.tagDisabled}>
                      {interval}
                    </span>
                  ))}
                </div>
              )}

              {/* 统计数据 */}
              <div style={styles.stats}>
                <div>标的：{cardStats ? cardStats.symbolCount.toLocaleString() : ex.symbolCount.toLocaleString()}</div>
                {cardStats && (
                  <div>待同步：≈ {cardStats.estimatedMissingBars.toLocaleString()}</div>
                )}
                <div>行数：{cardStats ? cardStats.totalRows.toLocaleString() : ex.totalRows.toLocaleString()}</div>
                <div style={{ color: (cardStats ? cardStats.lastSyncTime : ex.lastSyncTime) ? '#4caf50' : '#9e9e9e' }}>
                  {(cardStats ? cardStats.lastSyncTime : ex.lastSyncTime)
                    ? `最近同步：${new Date((cardStats ? cardStats.lastSyncTime : ex.lastSyncTime)!).toLocaleString('zh-CN')}`
                    : '未同步'}
                </div>
              </div>
            </div>
          )
        })}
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
    gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
    gap: '16px',
  },
  statusCard: {
    backgroundColor: '#fff',
    border: '1px solid #e0e0e0',
    borderRadius: '8px',
    padding: '16px',
  },
  exchangeName: { margin: '0 0 8px', fontSize: '18px', fontWeight: 600 },
  tagRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    marginBottom: '8px',
    flexWrap: 'wrap',
  },
  tagLabel: { fontSize: '12px', color: '#999', minWidth: '48px' },
  tagActive: {
    padding: '2px 8px',
    fontSize: '12px',
    backgroundColor: '#e3f2fd',
    color: '#1976d2',
    border: '1px solid #bbdefb',
    borderRadius: '10px',
    cursor: 'pointer',
    fontWeight: 500,
  },
  tagSelected: {
    backgroundColor: '#1976d2',
    color: '#fff',
    border: '1px solid #1565c0',
  },
  tagDisabled: {
    padding: '2px 8px',
    fontSize: '12px',
    backgroundColor: '#f5f5f5',
    color: '#bdbdbd',
    border: '1px solid #e0e0e0',
    borderRadius: '10px',
    cursor: 'not-allowed',
  },
  stats: { display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', color: '#666' },
}
