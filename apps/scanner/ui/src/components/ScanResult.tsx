import type { FC } from 'react'
import type { MatchedSymbol } from '../types'

interface Props {
  matched: MatchedSymbol[]
  scanning: boolean
  error: string | null
}

const ScanResult: FC<Props> = ({ matched, scanning, error }) => {
  if (scanning) return null
  if (error) {
    return (
      <div className="scan-result">
        <div className="error-message">❌ {error}</div>
      </div>
    )
  }
  if (matched.length === 0) return null

  return (
    <div className="scan-result">
      <label className="section-label">
        扫描结果（{matched.length} 个匹配）
      </label>
      <div className="result-list">
        {matched.map((item) => (
          <div key={item.symbol} className="result-item">
            <div className="result-info">
              <span className="result-symbol">{item.symbol}</span>
              <span className="result-name">{item.name}</span>
            </div>
            <div className="result-evidence">
              {Object.entries(item.evidence).map(([key, val]) => (
                <span key={key} className="evidence-tag">{val}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default ScanResult
