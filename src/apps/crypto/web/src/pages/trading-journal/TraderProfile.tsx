import type { TraderProfile as TraderProfileData } from '../../data/types'

interface Props {
  profile: TraderProfileData
}

const formatPnL = (v: number): string => {
  const sign = v >= 0 ? '+' : ''
  return `${sign}¥${v.toLocaleString()}`
}

const TraderProfile = ({ profile }: Props) => {
  const initial = profile.name.charAt(0)
  return (
    <div className="flex items-center gap-5 p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)]">
      {/* 头像 */}
      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[oklch(0.55_0.20_280)] to-[oklch(0.55_0.20_300)] flex items-center justify-center text-white text-xl font-['Instrument_Serif',serif] flex-shrink-0">
        {initial}
      </div>

      {/* 信息 */}
      <div className="flex-1">
        <div className="font-semibold text-[1.05rem] text-[var(--foreground)] mb-0.5">
          {profile.name}
        </div>
        <div className="text-xs text-[var(--muted)] font-['SF_Mono','Fira_Code',monospace]">
          ID: {profile.id} &nbsp;|&nbsp; 策略: {profile.strategy} &nbsp;|&nbsp; 入驻: {profile.joinDate}
        </div>
      </div>

      {/* 统计数据 */}
      <div className="flex gap-6 items-center">
        <StatBox label="总盈亏" value={formatPnL(profile.totalPnL)} colorClass="text-[oklch(0.60_0.18_150)]" />
        <div className="w-px h-8 bg-[var(--border)]" />
        <StatBox label="本月收益率" value={`${profile.monthlyReturn >= 0 ? '+' : ''}${profile.monthlyReturn}%`} colorClass="text-[oklch(0.60_0.18_150)]" />
        <div className="w-px h-8 bg-[var(--border)]" />
        <StatBox label="最大回撤" value={`${profile.maxDrawdown}%`} colorClass="text-[oklch(0.70_0.20_80)]" />
        <div className="w-px h-8 bg-[var(--border)]" />
        <StatBox label="夏普比率" value={String(profile.sharpeRatio)} colorClass="text-[oklch(0.55_0.20_280)]" />
      </div>
    </div>
  )
}

const StatBox = ({ label, value, colorClass }: { label: string; value: string; colorClass: string }) => (
  <div className="text-right">
    <div className="text-[11px] uppercase tracking-[0.06em] text-[var(--muted)] mb-0.5">{label}</div>
    <div className={`font-['SF_Mono','Fira_Code',monospace] font-semibold text-[0.95rem] ${colorClass}`}>{value}</div>
  </div>
)

export default TraderProfile
