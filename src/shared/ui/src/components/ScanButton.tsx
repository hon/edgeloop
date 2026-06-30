import type { FC } from 'react'
import { Button } from '../components/ui/button'

const LABELS = {
  idle: '🚀 开始扫描',
  scanning: '⏳ 扫描中...',
  retrying: (n: number, max: number) => `⏳ 重试中 (${n}/${max})`,
} as const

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
    ? LABELS.retrying(retryAttempt ?? 0, maxRetries ?? 0)
    : scanning
      ? LABELS.scanning
      : LABELS.idle

  return (
    <div className="py-1">
      <Button
        className="w-full bg-gradient-to-b from-[var(--brand-500)] to-[#6366f1] py-3.5 text-base font-semibold text-white hover:opacity-90"
        disabled={disabled || scanning}
        onClick={onClick}
      >
        {buttonText}
      </Button>
    </div>
  )
}

export default ScanButton
