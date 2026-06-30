import { Doughnut } from 'react-chartjs-2'
import { Chart as ChartJS, ArcElement, Tooltip } from 'chart.js'
import type { DistributionEntry } from '../../data/types'

ChartJS.register(ArcElement, Tooltip)

interface Props {
  distribution: DistributionEntry[]
}

const DistributionChart = ({ distribution }: Props) => {
  const data = {
    labels: distribution.map(d => d.label),
    datasets: [{
      data: distribution.map(d => d.value),
      backgroundColor: distribution.map(d => d.color),
      borderColor: '#151d2e',
      borderWidth: 3,
      hoverBorderColor: '#1e293b',
    }],
  }

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6">
      <div className="flex items-center gap-2 mb-5 text-[0.95rem] font-semibold text-[var(--foreground)]">
        <span className="w-[3px] h-4 rounded-sm bg-[oklch(0.55_0.20_280)]" />
        品种分布
      </div>
      <div className="relative h-[200px] flex items-center justify-center">
        <Doughnut
          data={data}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: '#1e293b',
                borderColor: '#2d4a6f',
                borderWidth: 1,
                titleColor: '#e8edf5',
                bodyColor: '#7a8ba8',
                padding: 10,
                cornerRadius: 8,
                callbacks: {
                  label: (ctx) => ` ${ctx.label}: ${ctx.parsed}%`,
                },
              },
            },
          }}
        />
        <div className="absolute text-center pointer-events-none">
          <div className="font-['SF_Mono','Fira_Code',monospace] text-[1.6rem] font-bold text-[var(--foreground)]">
            {distribution.length}
          </div>
          <div className="text-[11px] uppercase tracking-[0.06em] text-[var(--muted)]">品种</div>
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-2">
        {distribution.map((d) => (
          <div key={d.label} className="flex items-center justify-between px-2.5 py-1.5 rounded cursor-default hover:bg-[var(--bg)]">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: d.color }} />
              <span className="text-xs text-[var(--muted-foreground)]">{d.label}</span>
            </div>
            <span className="font-['SF_Mono','Fira_Code',monospace] text-xs font-medium text-[var(--foreground)]">
              {d.value}%
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default DistributionChart
