import type { FC } from 'react'
import type { MatchedSymbol } from '../types'

interface Props {
  matched: MatchedSymbol[]
  scanning: boolean
  error: string | null
  total?: number
  scanned?: number
  matchedCount?: number
  onRetry?: () => void
  autoRetrying?: boolean
  retryAttempt?: number
  maxRetries?: number
  needsManualRetry?: boolean
}

const ScanResult: FC<Props> = ({ matched, scanning, error, total = 0, scanned = 0, matchedCount = 0, onRetry, autoRetrying, retryAttempt = 0, maxRetries = 0, needsManualRetry }) => {
  if (error) {
    return (
      <div className="scan-result">
        <div className="error-message">❌ {error}</div>
        {needsManualRetry && onRetry && (
          <button className="retry-button" onClick={onRetry}>
            🔄 重试
          </button>
        )}
      </div>
    )
  }
  if (scanning) {
    const percent = total > 0 ? Math.round((scanned / total) * 100) : 0
    return (
      <div className="scan-progress" role="progressbar" aria-label="扫描进度" aria-valuenow={scanned} aria-valuemin={0} aria-valuemax={total}>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${percent}%` }} />
        </div>
        <span className="progress-text">
          {autoRetrying
            ? `⏳ 重试中 (${retryAttempt}/${maxRetries})...`
            : `已扫描 ${scanned}/${total}，匹配 ${matchedCount} 个`
          }
        </span>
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
