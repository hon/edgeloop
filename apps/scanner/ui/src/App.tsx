import { useState, useEffect, type FC } from 'react'
import MarketSelector from './components/MarketSelector'
import RulePicker from './components/RulePicker'
import ScanButton from './components/ScanButton'
import ScanResult from './components/ScanResult'
import { fetchRules, scanAll } from './api/scan'
import type { RuleMeta, MatchedSymbol } from './types'

const App: FC = () => {
  const [source, setSource] = useState('tickflow')
  const [rules, setRules] = useState<RuleMeta[]>([])
  const [selectedRule, setSelectedRule] = useState('')
  const [scanning, setScanning] = useState(false)
  const [matched, setMatched] = useState<MatchedSymbol[]>([])
  const [error, setError] = useState<string | null>(null)
  const [rulesLoading, setRulesLoading] = useState(true)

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
    try {
      const result = await scanAll({ source, ruleType: selectedRule })
      setMatched(result.matched)
    } catch (e) {
      setError(e instanceof Error ? e.message : '扫描失败')
    } finally {
      setScanning(false)
    }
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
        <ScanResult matched={matched} scanning={scanning} error={error} />
      </main>
    </div>
  )
}

export default App
