import type { FC } from 'react'

interface Props {
  disabled: boolean
  scanning: boolean
  onClick: () => void
  autoRetrying?: boolean
  retryAttempt?: number
  maxRetries?: number
}

/**
 * 扫描触发按钮组件，含自动重试状态指示。
 *
 * @param disabled - 是否禁用
 * @param scanning - 是否正在扫描
 * @param onClick - 点击回调
 * @param autoRetrying - 是否正在自动重试
 * @param retryAttempt - 当前重试次数
 * @param maxRetries - 最大重试次数
 */
const ScanButton: FC<Props> = ({
  disabled,
  scanning,
  onClick,
  autoRetrying,
  retryAttempt,
  maxRetries,
}) => {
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
