import { useState, useRef } from 'react'
import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js'
import type { ChartPeriod, PnLChartData } from '../../data/types'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend)

interface Props {
  charts: PnLChartData[]
}

const periods: { key: ChartPeriod; label: string }[] = [
  { key: '7d', label: '7日' },
  { key: '30d', label: '30日' },
  { key: '90d', label: '90日' },
  { key: '1y', label: '1年' },
]

const PnLChart = ({ charts }: Props) => {
  const [activePeriod, setActivePeriod] = useState<ChartPeriod>('7d')
  const chartRef = useRef<ChartJS<'line'>>(null)

  const current = charts.find(c => c.period === activePeriod) ?? charts[0]

  const data = {
    labels: current.labels,
    datasets: [
      {
        label: '累计盈亏',
        data: current.cumulative,
        borderColor: 'oklch(0.60 0.18 150)',
        backgroundColor: (ctx: { chart: { ctx: CanvasRenderingContext2D } }) => {
          const gradient = ctx.chart.ctx.createLinearGradient(0, 0, 0, 280)
          gradient.addColorStop(0, 'rgba(0, 224, 158, 0.15)')
          gradient.addColorStop(0.5, 'rgba(0, 224, 158, 0.05)')
          gradient.addColorStop(1, 'rgba(0, 224, 158, 0)')
          return gradient
        },
        borderWidth: 2,
        fill: true,
        tension: 0.4,
        pointRadius: 0,
        pointHoverRadius: 5,
        pointHoverBackgroundColor: 'oklch(0.60 0.18 150)',
        pointHoverBorderColor: '#0a0e17',
        pointHoverBorderWidth: 3,
      },
      {
        label: '日盈亏',
        data: current.values,
        borderColor: 'rgba(122, 139, 168, 0.4)',
        backgroundColor: 'transparent',
        borderWidth: 1,
        borderDash: [4, 4],
        fill: false,
        tension: 0.4,
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHoverBackgroundColor: '#7a8ba8',
      },
    ],
  }

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2 text-[0.95rem] font-semibold text-[var(--foreground)]">
          <span className="w-[3px] h-4 rounded-sm bg-[oklch(0.60_0.18_150)]" />
          盈亏走势
        </div>
        <div className="flex gap-0.5 rounded bg-[var(--bg)] p-0.5">
          {periods.map(p => (
            <button
              key={p.key}
              onClick={() => setActivePeriod(p.key)}
              className={`px-3.5 py-1.5 border-none bg-transparent text-xs font-['SF_Mono','Fira_Code',monospace] cursor-pointer rounded transition-all duration-200 ${
                activePeriod === p.key
                  ? 'bg-[var(--surface-alt)] text-[var(--foreground)] shadow-[0_2px_8px_rgba(0,0,0,0.2)]'
                  : 'text-[var(--muted)] hover:text-[var(--muted-foreground)]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="relative h-[280px]">
        <Line
          ref={chartRef}
          data={data}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
              legend: {
                display: true,
                position: 'top',
                align: 'end',
                labels: { color: '#7a8ba8', font: { family: "'SF Mono', 'Fira Code', monospace", size: 11 }, boxWidth: 12, boxHeight: 2, padding: 16 },
              },
              tooltip: {
                backgroundColor: '#1e293b',
                borderColor: '#2d4a6f',
                borderWidth: 1,
                titleColor: '#e8edf5',
                bodyColor: '#7a8ba8',
                padding: 12,
                cornerRadius: 8,
              },
            },
            scales: {
              x: {
                grid: { color: 'rgba(30, 45, 69, 0.3)' },
                ticks: { color: '#4a5a74', font: { family: "'SF Mono', 'Fira Code', monospace", size: 10 }, maxTicksLimit: 12, maxRotation: 0 },
                border: { display: false },
              },
              y: {
                grid: { color: 'rgba(30, 45, 69, 0.3)' },
                ticks: {
                  color: '#4a5a74',
                  font: { family: "'SF Mono', 'Fira Code', monospace", size: 10 },
                  callback: (v) => `${(Number(v) >= 0 ? '+' : '')}¥${(Number(v) / 1000).toFixed(0)}k`,
                },
                border: { display: false },
              },
            },
          }}
        />
      </div>
    </div>
  )
}

export default PnLChart
