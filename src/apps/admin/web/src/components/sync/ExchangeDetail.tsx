import { useState, useEffect, useCallback, useRef } from 'react'
import { fetchSyncSources, fetchSyncConfig, runSyncStream, pauseSync, fetchSyncRecords, fetchExchangeStatus } from '../../api/sync'
import { useApiCall } from '@hon/edgeloop/shared-ui'
import type { SyncConfigResponse, SyncRecordResponse, IntervalSyncStatus } from '../../types'

/** 日志条目 */
interface LogEntry {
  line: string
  id: number
}

/** 同步状态 */
type SyncState = 'idle' | 'syncing' | 'paused' | 'completed' | 'error'

/** 同步模式选项 */
const SYNC_MODES = [
  { value: 'incremental' as const, label: '增量同步' },
  { value: 'full' as const, label: '全量同步' },
] as const

/** 数据种类选项 */
const DATA_TYPES = [
  { value: 'kline', label: 'K线数据' },
] as const

/** 日志区块最大行数 */
const MAX_LOG_LINES = 2000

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
 * 同步详情页面。
 *
 * 提供完整的同步操作面板：数据源、同步模式、数据种类、时间周期选择，
 * 以及三态按钮（开始/暂停/继续）和实时日志流式输出。
 *
 * 支持：
 * - 三态状态机：idle → syncing → paused → syncing → ...
 * - 表单变化时实时匹配同步记录，动态判定"继续同步"还是"开始同步"
 * - beforeunload 保护（同步中关闭页面时弹窗确认）
 * - 同步状态预览：选择数据源和周期后自动展示该周期已同步数据概况
 */
export function ExchangeDetail() {
  const sourcesCall = useApiCall(fetchSyncSources)
  const configCall = useApiCall(fetchSyncConfig)

  // ── 表单状态 ──────────────────────────────────────────
  const [selectedExchange, setSelectedExchange] = useState('')
  const [syncMode, setSyncMode] = useState<'full' | 'incremental'>('incremental')
  // 数据种类（预留：当前仅支持 K线数据，后续可扩展为其他数据类型）
  const [selectedIntervals, setSelectedIntervals] = useState<string[]>([])

  // ── 日志与同步状态 ────────────────────────────────────
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [syncState, setSyncState] = useState<SyncState>('idle')
  const [syncResult, setSyncResult] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const logEndRef = useRef<HTMLDivElement>(null)
  const nextLogId = useRef(0)

  // 同步记录快照（挂载时拉取，供本地匹配使用）
  const recordsRef = useRef<SyncRecordResponse[]>([])

  // ── 可用时间周期（根据选中数据源从配置中提取）─────────
  const [availableIntervals, setAvailableIntervals] = useState<string[]>([])
  const [configData, setConfigData] = useState<SyncConfigResponse | null>(null)

  // ── 同步状态预览 ──────────────────────────────────────
  const [previewData, setPreviewData] = useState<IntervalSyncStatus | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  useEffect(() => {
    sourcesCall.execute()
    configCall.execute()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // 配置加载后缓存
  useEffect(() => {
    if (configCall.state.data) {
      setConfigData(configCall.state.data)
    }
  }, [configCall.state.data])

  // 选中数据源变化时更新可用时间周期
  useEffect(() => {
    if (selectedExchange && configData?.exchanges[selectedExchange]) {
      setAvailableIntervals(configData.exchanges[selectedExchange].intervals)
      // 默认选中第一个周期
      setSelectedIntervals([configData.exchanges[selectedExchange].intervals[0]])
    } else {
      setAvailableIntervals([])
      setSelectedIntervals([])
    }
  }, [selectedExchange, configData])

  // ── 同步状态预览：监听数据源和周期变化 ──────────────
  useEffect(() => {
    if (!selectedExchange || selectedIntervals.length === 0) {
      setPreviewData(null)
      return
    }

    let cancelled = false
    setPreviewLoading(true)

    fetchExchangeStatus(selectedExchange)
      .then(res => {
        if (cancelled) return
        const matched = res.intervals.find(i => i.interval === selectedIntervals[0])
        setPreviewData(matched ?? null)
      })
      .catch(() => {
        if (!cancelled) setPreviewData(null)
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false)
      })

    return () => { cancelled = true }
  }, [selectedExchange, selectedIntervals])

  // 日志自动滚动到底部
  useEffect(() => {
    if (logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [logs])

  // 组件卸载时中止同步
  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      abortRef.current = null
    }
  }, [])

  // ── 深度比较两个 params 对象（前端版本，与后端 admin.ts deepEqualParams 相同实现）──
  /**
   * 深度比较两个 params 对象的所有 key-value。
   * 不写死字段名，支持未来扩缩条件。数组按顺序内容相等判断。
   */
  function deepEqualParams(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
    const keysA = Object.keys(a).filter(k => a[k] !== undefined)
    const keysB = Object.keys(b).filter(k => b[k] !== undefined)
    if (keysA.length !== keysB.length) return false
    return keysA.every(key => {
      if (!(key in b)) return false
      const va = a[key]
      const vb = b[key]
      if (Array.isArray(va) && Array.isArray(vb)) {
        return va.length === vb.length && va.every((v, i) => v === vb[i])
      }
      return va === vb
    })
  }

  // ── 挂载时拉取 records ─────────────────────────────────
  useEffect(() => {
    let cancelled = false

    fetchSyncRecords().then(res => {
      if (!cancelled) {
        recordsRef.current = res.records
      }
    }).catch(() => {
      // records 拉取失败不阻断页面渲染，按无 paused 记录处理
    })

    return () => { cancelled = true }
  }, [])

  // ── 表单变化时实时匹配 paused 记录 ─────────────────────
  useEffect(() => {
    // 同步执行中不改变状态
    if (syncState === 'syncing') return

    const formParams: Record<string, unknown> = {
      exchange: selectedExchange || undefined,
      mode: syncMode,
      dataType: 'kline',
      intervals: selectedIntervals,
    }

    const matched = recordsRef.current.some(r =>
      (r.state === 'paused' || r.state === 'running') &&
      deepEqualParams(r.params as Record<string, unknown>, formParams),
    )

    if (matched && syncState !== 'paused') {
      setSyncState('paused')
      setSyncResult('⏸️ 有已暂停的同步会话，点击"继续同步"续传')
    } else if (!matched && syncState === 'paused') {
      // 之前是 paused，现在条件不匹配了 → 回到 idle
      setSyncState('idle')
      setSyncResult(null)
    }
  }, [selectedExchange, syncMode, selectedIntervals]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── beforeunload 保护 ─────────────────────────────────
  useEffect(() => {
    if (syncState !== 'syncing') return

    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = '' // 触发浏览器原生确认弹窗
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [syncState])

  // 同步进行中标记（供 App 层 SPA 导航拦截使用）
  useEffect(() => {
    (window as any).__syncRunning = syncState === 'syncing'
    return () => { (window as any).__syncRunning = false }
  }, [syncState])

  const sources = sourcesCall.state.data?.sources ?? []

  // ── 开始/继续同步 ─────────────────────────────────────
  const handleStartSync = useCallback(async () => {
    if (!selectedExchange || selectedIntervals.length === 0) return

    // 暂停状态续传时不清除日志，保留上下文
    if (syncState !== 'paused') {
      setLogs([])
    }
    setSyncResult(null)
    setSyncState('syncing')

    if (syncState !== 'paused') {
      nextLogId.current = 0
    }

    const abortController = new AbortController()
    abortRef.current = abortController

    try {
      const generator = runSyncStream({
        exchange: selectedExchange,
        intervals: selectedIntervals,
        // 续传时强制走增量模式，从 checkpoint 断点续传
        mode: syncState === 'paused' ? 'incremental' : syncMode,
        dataType: 'kline',
      }, abortController.signal)

      for await (const event of generator) {
        if (abortController.signal.aborted) break

        switch (event.type) {
          case 'log': {
            setLogs(prev => {
              const next: LogEntry = { line: event.data.line, id: nextLogId.current++ }
              const updated = [...prev, next]
              // 超过上限时丢弃最早的行
              return updated.length > MAX_LOG_LINES
                ? updated.slice(updated.length - MAX_LOG_LINES)
                : updated
            })
            break
          }
          case 'complete': {
            const { data } = event
            if (data.status === 'ok') {
              setSyncResult(`✅ 同步完成：插入 ${data.totalRows} 行，耗时 ${formatDuration(data.durationMs ?? 0)}`)
              setSyncState('completed')
            } else {
              setSyncResult(`❌ 同步失败：${data.message ?? '未知错误'}`)
              setSyncState('error')
            }
            break
          }
          case 'error': {
            setSyncResult(`❌ 连接失败：${event.data}`)
            setSyncState('error')
            break
          }
        }
      }
    } catch (err) {
      if (!abortController.signal.aborted) {
        setSyncResult(`❌ 同步异常：${err instanceof Error ? err.message : '未知错误'}`)
        setSyncState('error')
      }
    } finally {
      abortRef.current = null
    }
  }, [selectedExchange, selectedIntervals, syncMode, syncState])

  // ── 暂停同步 ─────────────────────────────────────────
  const handlePauseSync = useCallback(async () => {
    // 先中止前端 SSE 连接
    abortRef.current?.abort()
    abortRef.current = null

    try {
      // 调后端 pause API 保存 checkpoint
      await pauseSync()
      setSyncState('paused')
      setSyncResult('⏸️ 同步已暂停，可点击"继续同步"续传')
    } catch (err) {
      setSyncResult(`❌ 暂停失败：${err instanceof Error ? err.message : '未知错误'}`)
      // 暂停失败时重置状态，避免按钮永久卡在"暂停同步"
      setSyncState('error')
    }
  }, [])

  // 同步开始时也需要给日志追加首行
  useEffect(() => {
    if (syncState === 'syncing' && logs.length === 0) {
      const now = new Date().toISOString()
      const msg = `[${now}] 开始同步 — 数据源: ${selectedExchange}, 模式: ${syncMode === 'full' ? '全量' : '增量'}, 周期: ${selectedIntervals.join(', ')}`
      setLogs([{ line: msg, id: nextLogId.current++ }])
    }
  }, [syncState, selectedExchange, syncMode, selectedIntervals, logs.length])

  // ── 按钮属性 ─────────────────────────────────────────
  const getButtonProps = () => {
    switch (syncState) {
      case 'syncing':
        return {
          text: '⏸️ 暂停同步',
          disabled: false,
          onClick: handlePauseSync,
          bgColor: '#f57c00',
        }
      case 'paused':
        return {
          text: '▶️ 继续同步',
          disabled: selectedExchange === '' || selectedIntervals.length === 0,
          onClick: handleStartSync,
          bgColor: '#1976d2',
        }
      default: // idle, completed, error
        return {
          text: '▶️ 开始同步',
          disabled: selectedExchange === '' || selectedIntervals.length === 0,
          onClick: handleStartSync,
          bgColor: '#1976d2',
        }
    }
  }

  const btnProps = getButtonProps()

  return (
    <div style={styles.container}>
      {/* 卡片 1：同步配置面板 */}
      <div style={styles.card}>
        <h3 style={styles.cardTitle}>同步配置</h3>
        <div style={styles.formRow}>
          {/* 数据源 */}
          <label style={styles.label}>
            数据源：
            <select
              value={selectedExchange}
              onChange={e => setSelectedExchange(e.target.value)}
              style={styles.select}
              disabled={syncState === 'syncing'}
            >
              <option value="">请选择数据源…</option>
              {sources.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>

          {/* 同步模式 */}
          <label style={styles.label}>
            同步模式：
            <select
              value={syncMode}
              onChange={e => setSyncMode(e.target.value as 'full' | 'incremental')}
              style={styles.select}
              disabled={syncState === 'syncing'}
            >
              {SYNC_MODES.map(m => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </label>

          {/* 数据种类 */}
          <label style={styles.label}>
            数据种类：
            <select
              value="kline"
              style={styles.select}
              disabled={syncState === 'syncing'}
            >
              {DATA_TYPES.map(t => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </label>

          {/* 时间周期 */}
          <label style={styles.label}>
            时间周期：
            <select
              value={selectedIntervals[0] ?? ''}
              onChange={e => setSelectedIntervals(e.target.value ? [e.target.value] : [])}
              style={styles.select}
              disabled={!selectedExchange || syncState === 'syncing'}
            >
              {!selectedExchange ? (
                <option value="">请先选择数据源</option>
              ) : (
                availableIntervals.map(i => <option key={i} value={i}>{i}</option>
              ))}
            </select>
          </label>

          {/* 三态按钮 */}
          <button
            onClick={btnProps.onClick}
            disabled={btnProps.disabled}
            style={{
              ...styles.btn,
              backgroundColor: btnProps.bgColor,
              ...(btnProps.disabled ? styles.btnDisabled : {}),
            }}
          >
            {btnProps.text}
          </button>
        </div>
      </div>

      {/* 卡片：同步状态预览（选择数据源和周期后自动展示） */}
      {selectedExchange && selectedIntervals.length > 0 && (
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>同步状态</h3>
          {previewLoading && <p style={{ color: '#999' }}>加载中…</p>}
          {!previewLoading && !previewData && (
            <p style={{ color: '#999' }}>该周期尚未同步</p>
          )}
          {!previewLoading && previewData && (
            <div style={styles.previewGrid}>
              <div style={styles.previewItem}>
                <span style={styles.previewLabel}>标的</span>
                <span style={styles.previewValue}>{previewData.symbolCount.toLocaleString()}</span>
              </div>
              <div style={styles.previewItem}>
                <span style={styles.previewLabel}>待同步</span>
                <span style={styles.previewValue}>≈ {previewData.estimatedMissingBars.toLocaleString()}</span>
              </div>
              <div style={styles.previewItem}>
                <span style={styles.previewLabel}>行数</span>
                <span style={styles.previewValue}>{previewData.totalRows.toLocaleString()}</span>
              </div>
              <div style={styles.previewItem}>
                <span style={styles.previewLabel}>最近同步</span>
                <span style={{
                  ...styles.previewValue,
                  color: previewData.lastSyncTime ? '#4caf50' : '#9e9e9e',
                }}>
                  {previewData.lastSyncTime
                    ? new Date(previewData.lastSyncTime).toLocaleString('zh-CN')
                    : '—'}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 卡片 2：同步日志（同步开始后显示） */}
      {syncState !== 'idle' && (
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>同步日志</h3>
          <pre style={styles.logContent}>
            {logs.map(entry => entry.line).join('\n')}
            <div ref={logEndRef} />
          </pre>
          {syncResult && (
            <p style={{
              marginTop: '12px',
              fontWeight: 600,
              color: syncResult.includes('❌') ? '#f44336' : syncResult.includes('⏸️') ? '#f57c00' : syncResult.includes('⏳') ? '#1976d2' : '#4caf50',
            }}>
              {syncResult}
            </p>
          )}
          {syncState === 'syncing' && (
            <p style={{ marginTop: '12px', color: '#1976d2', fontWeight: 600 }}>
              ⏳ 同步执行中，日志实时更新…
            </p>
          )}
        </div>
      )}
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
  cardTitle: { margin: '0 0 16px', fontSize: '16px', fontWeight: 600 },
  formRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
    flexWrap: 'wrap',
  },
  label: { fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' },
  select: {
    padding: '6px 10px',
    borderRadius: '4px',
    border: '1px solid #ccc',
    fontSize: '14px',
    minWidth: '130px',
  },
  btn: {
    padding: '8px 24px',
    color: '#fff',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 600,
  },
  btnDisabled: {
    opacity: 0.6,
    cursor: 'not-allowed',
  },
  // 同步状态预览网格
  previewGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
    gap: '12px',
  },
  previewItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  previewLabel: {
    fontSize: '12px',
    color: '#999',
  },
  previewValue: {
    fontSize: '18px',
    fontWeight: 600,
    color: '#333',
  },
  logContent: {
    margin: 0,
    padding: '12px',
    backgroundColor: '#1e1e1e',
    color: '#d4d4d4',
    fontFamily: '"SF Mono", Monaco, "Cascadia Code", monospace',
    fontSize: '12px',
    lineHeight: '1.6',
    borderRadius: '4px',
    overflow: 'auto',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-all',
    maxHeight: '400px',
  },
}
