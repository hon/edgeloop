import type { MetricCardData } from '../../data/types'

const variantStyles: Record<string, { bar: string; bg: string; icon: string }> = {
  green:  { bar: 'bg-[oklch(0.60_0.18_150)]',  bg: 'bg-[oklch(0.60_0.18_150_/0.12)]', icon: 'text-[oklch(0.60_0.18_150)]' },
  red:    { bar: 'bg-[oklch(0.55_0.23_25)]',   bg: 'bg-[oklch(0.55_0.23_25_/0.12)]',  icon: 'text-[oklch(0.55_0.23_25)]' },
  blue:   { bar: 'bg-[oklch(0.55_0.20_280)]',  bg: 'bg-[oklch(0.55_0.20_280_/0.12)]', icon: 'text-[oklch(0.55_0.20_280)]' },
  amber:  { bar: 'bg-[oklch(0.70_0.20_80)]',   bg: 'bg-[oklch(0.70_0.20_80_/0.12)]',  icon: 'text-[oklch(0.70_0.20_80)]' },
  purple: { bar: 'bg-[oklch(0.55_0.20_300)]',  bg: 'bg-[oklch(0.55_0.20_300_/0.12)]', icon: 'text-[oklch(0.55_0.20_300)]' },
  neutral:{ bar: 'bg-[oklch(0.40_0_0)]',       bg: 'bg-[oklch(0.40_0_0_/0.12)]',      icon: 'text-[oklch(0.40_0_0)]' },
}

const MetricCard = ({ label, value, change, variant }: MetricCardData) => {
  const s = variantStyles[variant] ?? variantStyles.neutral
  return (
    <div className={`relative overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 transition-all duration-300 hover:border-[var(--brand)] hover:-translate-y-0.5 hover:shadow-[0_8px_32px_rgba(0,0,0,0.3)]`}>
      {/* 顶部色条 */}
      <div className={`absolute top-0 left-0 right-0 h-0.5 ${s.bar}`} />

      <div className="flex items-center justify-between mb-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
          {label}
        </span>
      </div>

      <div className="font-['SF_Mono','Fira_Code',monospace] text-xl font-bold leading-tight mb-1.5"
        style={{ color: variant === 'green' ? 'oklch(0.60 0.18 150)' :
                 variant === 'red' ? 'oklch(0.55 0.23 25)' :
                 variant === 'purple' ? 'oklch(0.55 0.20 300)' : 'var(--foreground)' }}>
        {value}
      </div>

      <div className={`font-['SF_Mono','Fira_Code',monospace] text-[11px] flex items-center gap-1 ${
        change.direction === 'up' ? 'text-[oklch(0.60_0.18_150)]' : 'text-[oklch(0.55_0.23_25)]'
      }`}>
        {change.direction === 'up' ? '▲' : '▼'} {change.text}
      </div>
    </div>
  )
}

export default MetricCard
