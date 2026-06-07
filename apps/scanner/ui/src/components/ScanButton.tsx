import type { FC } from 'react'

interface Props {
  disabled: boolean
  scanning: boolean
  onClick: () => void
}

const ScanButton: FC<Props> = ({ disabled, scanning, onClick }) => (
  <div className="scan-button-wrapper">
    <button
      className="scan-button"
      disabled={disabled || scanning}
      onClick={onClick}
    >
      {scanning ? '⏳ 扫描中...' : '🚀 开始扫描'}
    </button>
  </div>
)

export default ScanButton
