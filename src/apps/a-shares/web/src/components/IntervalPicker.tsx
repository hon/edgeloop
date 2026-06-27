import type { FC } from 'react'

interface Props {
  value: string
  onChange: (interval: string) => void
}

/**
 * PYTDX（通达信）数据源支持的 K 线周期。
 * 与 `data/market-data-sync/sync.config.json` 的 PYTDX intervals 字段保持一致。
 */
const INTERVALS = [
  { value: '1h', label: '1h' },
  { value: '1D', label: '1D' },
  { value: '1W', label: '1W' },
]

const IntervalPicker: FC<Props> = ({ value, onChange }) => (
  <div className="interval-picker">
    <label className="section-label">K 线周期</label>
    <div className="interval-options">
      {INTERVALS.map((iv) => (
        <button
          key={iv.value}
          className={`interval-btn ${value === iv.value ? 'active' : ''}`}
          onClick={() => onChange(iv.value)}
        >
          {iv.label}
        </button>
      ))}
    </div>
  </div>
)

export default IntervalPicker
