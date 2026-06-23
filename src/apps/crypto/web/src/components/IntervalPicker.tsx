import type { FC } from 'react'

interface Props {
  value: string
  onChange: (interval: string) => void
}

const INTERVALS = [
  { value: '5m', label: '5m' },
  { value: '15m', label: '15m' },
  { value: '30m', label: '30m' },
  { value: '1h', label: '1h' },
  { value: '4h', label: '4h' },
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
