import type { FC } from 'react'

interface Props {
  value: string
  onChange: (interval: string) => void
}

/** OKX 数据源支持的 K 线周期（与 data/market-data-sync/sync.config.json 保持一致） */
const INTERVALS = [
  { value: '3m', label: '3m' },
  { value: '15m', label: '15m' },
  { value: '1h', label: '1h' },
  { value: '4h', label: '4h' },
  { value: '1D', label: '1D' },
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
