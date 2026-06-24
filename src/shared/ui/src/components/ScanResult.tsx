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
  scanCompleted?: boolean
}

/**
 * 扫描结果展示面板，涵盖进度、匹配列表、错误与重试。
 *
 * @param matched - 匹配的标的列表
 * @param scanning - 是否正在扫描
 * @param error - 错误信息
 * @param total - 总扫描数
 * @param scanned - 已扫描数
 * @param matchedCount - 匹配数
 * @param onRetry - 重试回调
 * @param autoRetrying - 是否正在自动重试
 * @param retryAttempt - 当前重试次数
 * @param maxRetries - 最大重试次数
 * @param needsManualRetry - 是否需要手动重试
 * @param scanCompleted - 扫描是否已完成（区别于"从未扫描"）
 */
const ScanResult: FC<Props> = ({
  matched,
  scanning,
  error,
  total = 0,
  scanned = 0,
  matchedCount = 0,
  onRetry,
  autoRetrying,
  retryAttempt = 0,
  maxRetries = 0,
  needsManualRetry,
  scanCompleted = false,
}) => {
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
    if (total === 0 && !autoRetrying) {
      return (
        <div className="scan-progress">
          <span className="progress-text connecting">正在连接扫描服务...</span>
        </div>
      )
    }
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

  // 有匹配时始终渲染结果
  if (matched.length > 0) {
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

  // 扫描完成无线索（scanCompleted 区分"从未扫描"和"扫描完成"）
  if (scanCompleted) {
    return (
      <div className="scan-result">
        <div className="empty-result">
          扫描完成，没有匹配标的
        </div>
      </div>
    )
  }

  return null
}

export default ScanResult
