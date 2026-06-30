import type { FC } from 'react'
import type { RuleMeta } from '../types'
import type { ParamDef } from '@hon/edgeloop-types'
import { Checkbox } from '../components/ui/checkbox'
import { Input } from '../components/ui/input'
import { cn } from '../lib/utils'

const LABELS = {
  scanRules: '扫描规则',
  ruleTemplates: '规则模版',
  hint: '（多选·AND 逻辑）',
  loading: '加载规则中...',
  empty: '暂无可用规则',
  noBasicRules: '暂无基础规则',
} as const

interface Props {
  rules: RuleMeta[]
  selected: string[]
  onSelect: (ruleIds: string[]) => void
  ruleParams: Record<string, Record<string, unknown>>
  onParamChange: (ruleId: string, params: Record<string, unknown>) => void
  loading: boolean
}

/**
 * 规则选择器组件，支持多条规则多选（AND 组合扫描）。
 *
 * 选中规则后，在规则名下方展开参数输入面板（number input / select dropdown）。
 * 参数元数据来自后端返回的 paramsSchema。
 *
 * @param rules - 规则列表
 * @param selected - 当前勾选的规则 ID 数组
 * @param onSelect - 选中变更回调，传入全部勾选的 ID 数组
 * @param ruleParams - 每条规则的当前参数值，key 为规则 ID
 * @param onParamChange - 参数变更回调，传入规则 ID 和新的 params 对象
 * @param loading - 是否正在加载
 */
const RulePicker: FC<Props> = ({ rules, selected, onSelect, ruleParams, onParamChange, loading }) => {
  const basicRules = rules.filter(r => r.type !== 'template')
  const templateRules = rules.filter(r => r.type === 'template')

  const handleToggle = (ruleId: string) => {
    const next = selected.includes(ruleId)
      ? selected.filter(id => id !== ruleId)
      : [...selected, ruleId]
    onSelect(next)
  }

  /** 初始化或获取规则参数（优先用已设置的，否则用 schema 默认值） */
  const getParams = (rule: RuleMeta): Record<string, unknown> => {
    if (ruleParams[rule.id]) return ruleParams[rule.id]
    if (!rule.paramsSchema) return {}
    const defaults: Record<string, unknown> = {}
    for (const p of rule.paramsSchema) {
      defaults[p.key] = p.default
    }
    return defaults
  }

  /** 渲染单个参数控件 */
  const renderParamInput = (ruleId: string, param: ParamDef, currentVal: unknown) => {
    if (param.type === 'checkbox') {
      return (
        <Checkbox
          key={param.key}
          checked={!!currentVal}
          onCheckedChange={(checked) => {
            const next = { ...getParams(rules.find(r => r.id === ruleId)!), [param.key]: checked }
            onParamChange(ruleId, next)
          }}
        />
      )
    }
    if (param.type === 'select') {
      return (
        <select
          key={param.key}
          className="rounded-md border border-border bg-background px-2 py-2 text-xs outline-none transition-colors focus:border-ring focus:ring-[3px] focus:ring-ring/50"
          value={String(currentVal ?? param.default)}
          onChange={e => {
            const next = { ...getParams(rules.find(r => r.id === ruleId)!), [param.key]: e.target.value }
            onParamChange(ruleId, next)
          }}
        >
          {(param.options ?? []).map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      )
    }
    return (
      <Input
        key={param.key}
        type="number"
        className="w-16 px-2 py-2"
        min={param.min}
        max={param.max}
        step={param.step ?? 1}
        value={String(currentVal ?? param.default)}
        onChange={e => {
          const next = { ...getParams(rules.find(r => r.id === ruleId)!), [param.key]: Number(e.target.value) }
          onParamChange(ruleId, next)
        }}
      />
    )
  }

  const renderRuleItem = (rule: RuleMeta) => {
    const isChecked = selected.includes(rule.id)
    const hasParams = isChecked && rule.paramsSchema && rule.paramsSchema.length > 0
    const params = getParams(rule)

    return (
      <div
        key={rule.id}
        className={cn(
          'border-b border-border last:border-b-0',
          isChecked && 'bg-accent/10',
        )}
      >
        <div
          className={cn(
            'flex cursor-pointer items-center gap-2.5 px-4 py-2.5 transition-colors hover:bg-accent/5',
            isChecked && 'bg-accent/8',
          )}
          title={rule.description}
          onClick={() => handleToggle(rule.id)}
        >
          <Checkbox
            checked={isChecked}
            onCheckedChange={() => handleToggle(rule.id)}
          />
          <span className="flex-1 text-sm">{rule.name}</span>
          <span className="cursor-help text-xs text-muted-foreground" title={rule.description}>ⓘ</span>
        </div>
        {hasParams && (
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 px-4 pt-2 pb-3">
            {rule.paramsSchema!.map(p => (
              <div key={p.key} className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">{p.label}</span>
                {renderParamInput(rule.id, p, params[p.key])}
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  if (loading) {
    return <p className="py-2 text-sm text-muted-foreground">{LABELS.loading}</p>
  }

  if (rules.length === 0) {
    return <p className="py-2 text-sm text-muted-foreground">{LABELS.empty}</p>
  }

  const renderGroup = (title: string, items: RuleMeta[]) => (
    <div>
      <label className="mb-2 mt-4 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
        <span className="ml-1 font-normal normal-case tracking-normal"> {LABELS.hint}</span>
      </label>
      <div className="overflow-hidden rounded-lg border border-border">
        {items.length > 0
          ? items.map(renderRuleItem)
          : <p className="px-4 py-2 text-sm text-muted-foreground">{LABELS.noBasicRules}</p>
        }
      </div>
    </div>
  )

  return (
    <div className="flex flex-col gap-2">
      {renderGroup(LABELS.scanRules, basicRules)}
      {templateRules.length > 0 && renderGroup(LABELS.ruleTemplates, templateRules)}
    </div>
  )
}

export default RulePicker
