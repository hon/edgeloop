import type { FC } from 'react'
import type { RuleMeta } from '../types'
import type { ParamDef } from '@hon/edgeloop-types'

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
        <input
          key={param.key}
          type="checkbox"
          className="param-checkbox"
          checked={!!currentVal}
          onChange={e => {
            const next = { ...getParams(rules.find(r => r.id === ruleId)!), [param.key]: e.target.checked }
            onParamChange(ruleId, next)
          }}
        />
      )
    }
    if (param.type === 'select') {
      return (
        <select
          key={param.key}
          className="param-select"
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
      <input
        key={param.key}
        type="number"
        className="param-input"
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
      <div key={rule.id} className={`rule-item-wrapper ${isChecked ? 'checked' : ''}`}>
        <label
          className={`rule-item ${isChecked ? 'selected' : ''}`}
          title={rule.description}
        >
          <input
            type="checkbox"
            value={rule.id}
            checked={isChecked}
            onChange={() => handleToggle(rule.id)}
          />
          <span className="rule-name">{rule.name}</span>
          <span className="rule-info" title={rule.description}>ⓘ</span>
        </label>
        {hasParams && (
          <div className="rule-params">
            {rule.paramsSchema!.map(p => (
              <div key={p.key} className="param-row">
                <span className="param-label">{p.label}</span>
                {renderParamInput(rule.id, p, params[p.key])}
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  if (loading) {
    return (
      <div className="rule-picker">
        <p className="loading-text">加载规则中...</p>
      </div>
    )
  }

  if (rules.length === 0) {
    return (
      <div className="rule-picker">
        <p className="loading-text">暂无可用规则</p>
      </div>
    )
  }

  return (
    <div className="rule-picker">
      <div className="rule-group">
        <label className="section-label">
          扫描规则
          <span className="label-hint">（多选·AND 逻辑）</span>
        </label>
        <div className="rule-list">
          {basicRules.length > 0
            ? basicRules.map(renderRuleItem)
            : <p className="loading-text">暂无基础规则</p>
          }
        </div>
      </div>
      {templateRules.length > 0 && (
        <div className="rule-group">
          <label className="section-label">
            规则模版
            <span className="label-hint">（多选·AND 逻辑）</span>
          </label>
          <div className="rule-list">
            {templateRules.map(renderRuleItem)}
          </div>
        </div>
      )}
    </div>
  )
}

export default RulePicker
