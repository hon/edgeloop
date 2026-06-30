import type { FC } from 'react'
import { Button } from '../components/ui/button'
import { cn } from '../lib/utils'

export interface MarketOption {
  value: string
  label: string
  desc?: string
}

interface Props {
  value: string
  onChange: (source: string) => void
  options?: MarketOption[]
  label?: string
  disabled?: boolean
}

const DEFAULT_OPTIONS: MarketOption[] = [
  { value: 'tickflow', label: '🇨🇳 A股', desc: '沪深两市股票 (TickFlow)' },
  { value: 'okx', label: 'OKX 永续合约', desc: '数字货币永续合约 (OKX)' },
]

/**
 * 数据源/交易所选择器组件。
 *
 * @param value - 当前选中的值
 * @param onChange - 选中变化回调
 * @param options - 可选项列表，默认提供 A 股和 OKX
 * @param label - 选择器标题，默认"选择市场"
 * @param disabled - 是否禁用
 */
const MarketSelector: FC<Props> = ({
  value,
  onChange,
  options = DEFAULT_OPTIONS,
  label = '选择市场',
  disabled = false,
}) => (
  <div>
    <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {label}
    </label>
    <div className="flex gap-2">
      {options.map((m) => (
        <Button
          key={m.value}
          variant="outline"
          className={cn(
            'flex-1',
            value === m.value && 'border-brand bg-brand/15 text-brand',
          )}
          onClick={() => onChange(m.value)}
          title={m.desc}
          disabled={disabled}
        >
          {m.label}
        </Button>
      ))}
    </div>
  </div>
)

export default MarketSelector
