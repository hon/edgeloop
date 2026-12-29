import { useState, useEffect, useCallback, useRef } from 'react'
import IntervalPicker from '../components/IntervalPicker'
import { RulePicker, ScanButton, ScanResult, useApiCall } from '@hon/edgeloop-shared-ui'
import { fetchRules, scanAllStream } from '../api/scan'
import type { RuleMeta, MatchedSymbol } from '../types'

const PAGE_SIZE = 10

const ScannerPage = () => {
  const source = 'mootdx'
  const [interval, setInterval] = useState('1D')
  const [rules, setRules] = useState<RuleMeta[]>([])
  const [selectedRules, setSelectedRules] = useState<string[]>([])
  const [ruleParams, setRuleParams] = useState<Record<string, Record<string, unknown>>>({})
  const [rulesLoading, setRulesLoading] = useState(true)
  const [localError, setLocalError] = useState<string | null>(null)

  /**
   * 按 A 股交易时段计算扫描窗口（天）。A 股日交易 4h，非 7×24。
   * 目标 ~240 根 bar 供 MACD 等指标使用。
   */
  const getScanDays = (iv: string): number => {
    switch (iv) {
      case '1W': return 730  // 730 天 ≈ 100 根周线，足够 MACD
      case '1D': return 365  // 365 天 ≈ 250 个交易日
      default:   return 60   // 1h: 每天 4 根，60 天 ≈ 240 根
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
      scanAllStream({ source, ruleTypes: selectedRules, ruleParams, interval, from: Date.now() - days * 86400000, to: Date.now() }, {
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
  }, [selectedRules, ruleParams, interval])

  // useApiCall manages loading / autoRetrying / error / needsManualRetry for the scan lifecycle
  const { state, execute, reset } = useApiCall(fetcher, {
    retry: { maxRetries: 2, baseDelay: 200 },
  })

  // Load rules on mount
  useEffect(() => {
    fetchRules()
      .then((data) => {
        setRules(data)
        // 默认选中板块选择规则，板块参数默认全选
        if (data.some(r => r.id === 'board-select')) {
          setSelectedRules(['board-select'])
          setRuleParams({ 'board-select': { mainBoard: true, gem: true, star: true } })
        }
      })
      .catch((e) => setLocalError(e.message))
      .finally(() => setRulesLoading(false))
  }, [])

  const handleSelect = useCallback((ids: string[]) => {
    setSelectedRules(ids)
    const nextParams: Record<string, Record<string, unknown>> = {}
    for (const id of ids) {
      nextParams[id] = ruleParams[id] ?? {}
    }
    setRuleParams(nextParams)
  }, [ruleParams])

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
        <p className="app-subtitle">A股市场扫描器 · 通达信</p>
      </header>
      <main className="app-main">
        <IntervalPicker value={interval} onChange={setInterval} />
        <RulePicker
          rules={rules}
          selected={selectedRules}
          onSelect={handleSelect}
          ruleParams={ruleParams}
          onParamChange={(id, params) => setRuleParams(prev => ({ ...prev, [id]: params }))}
          loading={rulesLoading}
        />
        <ScanButton
          disabled={selectedRules.length === 0}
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
