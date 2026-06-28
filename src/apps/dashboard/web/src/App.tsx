import { useState, useEffect, useCallback, useRef } from 'react'
import { MarketSelector, RulePicker, ScanButton, ScanResult, useApiCall } from '@hon/edgeloop/shared-ui'
import { fetchRules, scanAllStream } from './api/scan'
import type { RuleMeta, MatchedSymbol } from './types'

const App = () => {
  const [source, setSource] = useState('tickflow')
  const [rules, setRules] = useState<RuleMeta[]>([])
  const [selectedRules, setSelectedRules] = useState<string[]>([])
  const [rulesLoading, setRulesLoading] = useState(true)
  const [localError, setLocalError] = useState<string | null>(null)

  // Real-time scan progress state (updated via scanAllStream callbacks)
  const [total, setTotal] = useState(0)
  const [scanned, setScanned] = useState(0)
  const [matchedCount, setMatchedCount] = useState(0)
  const [liveMatched, setLiveMatched] = useState<MatchedSymbol[]>([])

  // Ref to track accumulative matched array inside fetcher closure
  const matchedRef = useRef<MatchedSymbol[]>([])

  // Fetcher: wraps scanAllStream callbacks into a Promise
  const fetcher = useCallback(async () => {
    matchedRef.current = []
    setLiveMatched([])
    setTotal(0)
    setScanned(0)
    setMatchedCount(0)
    setLocalError(null)

    await new Promise<void>((resolve, reject) => {
      scanAllStream({ source, ruleTypes: selectedRules }, {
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

    return [...matchedRef.current]
  }, [source, selectedRules])

  // useApiCall manages loading / autoRetrying / error / needsManualRetry for the scan lifecycle
  const { state, execute, reset } = useApiCall(fetcher, {
    retry: { maxRetries: 2, baseDelay: 200 },
  })

  // Load rules on mount
  useEffect(() => {
    fetchRules()
      .then((data) => {
        setRules(data)
        if (data.length > 0) setSelectedRules([data[0].id])
      })
      .catch((e) => setLocalError(e.message))
      .finally(() => setRulesLoading(false))
  }, [])

  const handleScan = useCallback(() => {
    reset()
    setLiveMatched([])
    execute()
  }, [reset, execute])

  const displayError = state.error ?? localError

  return (
    <div className="app">
      <header className="app-header">
        <h1>Scanner</h1>
        <p className="app-subtitle">交易扫描器</p>
      </header>
      <main className="app-main">
        <MarketSelector value={source} onChange={setSource} />
        <RulePicker
          rules={rules}
          selected={selectedRules}
          onSelect={setSelectedRules}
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
        />
      </main>
    </div>
  )
}

export default App
