import { useState, useEffect, type FC } from 'react'
import MarketSelector from './components/MarketSelector'
import RulePicker from './components/RulePicker'
import ScanButton from './components/ScanButton'
import ScanResult from './components/ScanResult'
import { fetchRules, scanAllStream } from './api/scan'
import type { RuleMeta, MatchedSymbol } from './types'

const App: FC = () => {
  const [source, setSource] = useState('tickflow')
  const [rules, setRules] = useState<RuleMeta[]>([])
  const [selectedRule, setSelectedRule] = useState('')
  const [scanning, setScanning] = useState(false)
  const [matched, setMatched] = useState<MatchedSymbol[]>([])
  const [error, setError] = useState<string | null>(null)
  const [rulesLoading, setRulesLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [scanned, setScanned] = useState(0)
  const [matchedCount, setMatchedCount] = useState(0)

  useEffect(() => {
    fetchRules()
      .then((data) => {
        setRules(data)
        if (data.length > 0) setSelectedRule(data[0].id)
      })
      .catch((e) => setError(e.message))
      .finally(() => setRulesLoading(false))
  }, [])

  const handleScan = async () => {
    if (!selectedRule) return
    setScanning(true)
    setError(null)
    setMatched([])
    setTotal(0)
    setScanned(0)
    setMatchedCount(0)

    await scanAllStream({ source, ruleType: selectedRule }, {
      onProgress: ({ scanned, total, matched }) => {
        setScanned(scanned)
        setTotal(total)
        setMatchedCount(matched)
      },
      onMatched: (symbol) => {
        setMatched((prev) => [...prev, symbol])
      },
      onComplete: () => {
        setScanning(false)
      },
      onError: (message) => {
        setError(message)
        setScanning(false)
      },
    })
  }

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
          selected={selectedRule}
          onSelect={setSelectedRule}
          loading={rulesLoading}
        />
        <ScanButton
          disabled={!selectedRule}
          scanning={scanning}
          onClick={handleScan}
        />
        <ScanResult
          matched={matched}
          scanning={scanning}
          error={error}
          total={total}
          scanned={scanned}
          matchedCount={matchedCount}
        />
      </main>
    </div>
  )
}

export default App
