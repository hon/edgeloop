import type { FC } from 'react'

interface Props {
  disabled: boolean
  scanning: boolean
  onClick: () => void
  autoRetrying?: boolean
  retryAttempt?: number
  maxRetries?: number
}

const ScanButton: FC<Props> = ({ disabled, scanning, onClick, autoRetrying, retryAttempt, maxRetries }) => {
  const buttonText = scanning && autoRetrying
    ? `⏳ 重试中 (${retryAttempt}/${maxRetries})`
    : scanning
      ? '⏳ 扫描中...'
      : '🚀 开始扫描'

  return (
    <div className="scan-button-wrapper">
      <button
        className="scan-button"
        disabled={disabled || scanning}
        onClick={onClick}
      >
        {buttonText}
      </button>
    </div>
  )
}

export default ScanButton
