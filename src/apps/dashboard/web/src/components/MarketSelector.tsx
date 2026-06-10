import type { FC } from 'react'

interface Props {
  value: string
  onChange: (source: string) => void
}

const MARKETS = [
  { value: 'tickflow', label: '🇨🇳 A股', desc: '沪深两市股票 (TickFlow)' },
  { value: 'okx', label: 'OKX 永续合约', desc: '数字货币永续合约 (OKX)' },
]

const MarketSelector: FC<Props> = ({ value, onChange }) => (
  <div className="market-selector">
    <label className="section-label">选择市场</label>
    <div className="market-options">
      {MARKETS.map((m) => (
        <button
          key={m.value}
          className={`market-btn ${value === m.value ? 'active' : ''}`}
          onClick={() => onChange(m.value)}
          title={m.desc}
        >
          {m.label}
        </button>
      ))}
    </div>
  </div>
)

export default MarketSelector
