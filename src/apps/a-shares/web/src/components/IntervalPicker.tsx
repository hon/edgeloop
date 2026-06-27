import type { FC } from 'react'

interface Props {
  value: string
  onChange: (interval: string) => void
}

/**
 * A 股数据源当前支持的 K 线周期。
 *
 * - TICKFLOW 免费层：仅 `1D`（日线）
 * - PYTDX：`1h`, `1D`, `1W`
 *
 * 与 `data/market-data-sync/sync.config.json` 的 TICKFLOW/PYTDX intervals 字段保持一致。
 * `1W` 预留，PYTDX 接入后启用。
 */
const INTERVALS = [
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
