import type { TopHolding } from '../../data/types'

interface Props {
  holdings: TopHolding[]
}

const TopHoldings = ({ holdings }: Props) => (
  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6">
    <div className="flex items-center gap-2 mb-5 text-[0.95rem] font-semibold text-[var(--foreground)]">
      <span className="w-[3px] h-4 rounded-sm bg-[oklch(0.70_0.20_80)]" />
      持仓盈亏 TOP
    </div>
    {holdings.map((h, i) => {
      const isPositive = h.pnl >= 0
      return (
        <div key={h.symbol} className="flex items-center gap-3 py-2.5 border-b border-[rgba(30,45,69,0.5)] last:border-b-0">
          <span className="font-['SF_Mono','Fira_Code',monospace] text-[11px] text-[var(--muted)] w-[18px] text-center">
            {i + 1}
          </span>
          <span className="font-['SF_Mono','Fira_Code',monospace] font-semibold text-[0.85rem] text-[var(--foreground)] flex-1">
            {h.symbol}
          </span>
          <span className={`font-['SF_Mono','Fira_Code',monospace] text-xs font-medium text-right ${
            isPositive ? 'text-[oklch(0.60_0.18_150)]' : 'text-[oklch(0.55_0.23_25)]'
          }`}>
            {isPositive ? '+' : ''}¥{h.pnl.toLocaleString()}
          </span>
        </div>
      )
    })}
  </div>
)

export default TopHoldings
