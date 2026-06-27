import { useState, useEffect, useCallback, useRef } from 'react'
import IntervalPicker from './components/IntervalPicker'
import { RulePicker, ScanButton, ScanResult, useApiCall } from '@hon/edgeloop/shared-ui'
import { fetchRules, scanAllStream } from './api/scan'
import type { RuleMeta, MatchedSymbol } from './types'

const PAGE_SIZE = 10

const ScannerPage = () => {
  const source = 'tickflow'
  const [interval, setInterval] = useState('1D')
  const [rules, setRules] = useState<RuleMeta[]>([])
  const [selectedRule, setSelectedRule] = useState('')
  const [rulesLoading, setRulesLoading] = useState(true)
  const [localError, setLocalError] = useState<string | null>(null)

  /**
   * 按 A 股交易时段计算扫描窗口（天）。
   * A 股日交易时段 4 小时（9:30-11:30, 13:00-15:00），非 7×24，
   * 需更长日历跨度获取足够 K 线——目标 ~240 根 bar 供 MACD 等指标使用。
   */
  const getScanDays = (iv: string): number => {
    switch (iv) {
      case '1D': return 365  // 365 天 ≈ 250 个交易日
      case '1h': return 60   // 每天 4 根 1h 线，60 天 ≈ 240 根
      case '30m': return 30  // 每天 8 根，30 天 ≈ 240 根
      case '15m': return 15  // 每天 16 根，15 天 ≈ 240 根
      default:   return 5    // 5m: 每天 48 根，5 天 ≈ 240 根
    }
  }

  // Real-time scan progress state (updated via scanAllStream callbacks)
  const [total, setTotal] = useState(0)
  const [scanned, setScanned] = useState(0)
  const [matchedCount, setMatchedCount] = useState(0)
  const [liveMatched, setLiveMatched] = useState<MatchedSymbol[]>([])

  // Tracks whether a scan has completed (for result display after scan)
  const [scanCompleted, setScanCompleted] = useState(false)

  // Pagination state
  const [page, setPage] = useState(1)

  // Ref to track accumulative matched array inside fetcher closure
  const matchedRef = useRef<MatchedSymbol[]>([])

  // Fetcher: wraps scanAllStream callbacks into a Promise
  const fetcher = useCallback(async () => {
    setScanCompleted(false)
    matchedRef.current = []
    setLiveMatched([])
    setTotal(0)
    setScanned(0)
    setMatchedCount(0)
    setLocalError(null)

    const days = getScanDays(interval)

    await new Promise<void>((resolve, reject) => {
      scanAllStream({ source, ruleType: selectedRule, interval, from: Date.now() - days * 86400000, to: Date.now() }, {
        onProgress: (p) => {
          setScanned(p.scanned)
          setTotal(p.total)
          setMatchedCount(p.matched)
        },
        onMatched: (symbol) => {
          matchedRef.current.push(symbol)
          setLiveMatched([...matchedRef.current])
        },
        onComplete: () => resolve(),
        onError: (message) => reject(new Error(message)),
      })
    })

    setScanCompleted(true)
    return [...matchedRef.current]
  }, [selectedRule, interval])

  // useApiCall manages loading / autoRetrying / error / needsManualRetry for the scan lifecycle
  const { state, execute, reset } = useApiCall(fetcher, {
    retry: { maxRetries: 2, baseDelay: 200 },
  })

  // Load rules on mount
  useEffect(() => {
    fetchRules()
      .then((data) => {
        setRules(data)
        if (data.length > 0) setSelectedRule(data[0].id)
      })
      .catch((e) => setLocalError(e.message))
      .finally(() => setRulesLoading(false))
  }, [])

  const handleScan = useCallback(() => {
    reset()
    setLiveMatched([])
    setPage(1)
    execute()
  }, [reset, execute])

  const displayError = state.error ?? localError

  return (
    <div className="app">
      <header className="app-header">
        <h1>A股 Scanner</h1>
        <p className="app-subtitle">A股市场扫描器 · TickFlow / 通达信</p>
      </header>
      <main className="app-main">
        <IntervalPicker value={interval} onChange={setInterval} />
        <RulePicker
          rules={rules}
          selected={selectedRule}
          onSelect={setSelectedRule}
          loading={rulesLoading}
        />
        <ScanButton
          disabled={!selectedRule}
          scanning={state.loading}
          onClick={handleScan}
          autoRetrying={state.autoRetrying}
          retryAttempt={state.retryAttempt}
          maxRetries={2}
        />
        <ScanResult
          matched={liveMatched}
          scanning={state.loading}
          error={displayError}
          total={total}
          scanned={scanned}
          matchedCount={matchedCount}
          onRetry={handleScan}
          autoRetrying={state.autoRetrying}
          retryAttempt={state.retryAttempt}
          maxRetries={2}
          needsManualRetry={state.needsManualRetry}
          scanCompleted={scanCompleted}
          page={page}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </main>
    </div>
  )
}

export default ScannerPage
