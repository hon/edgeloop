import type { FC } from 'react'
import type { RuleMeta } from '../types'

interface Props {
  rules: RuleMeta[]
  selected: string[]
  onSelect: (ruleIds: string[]) => void
  loading: boolean
}

/**
 * 规则选择器组件，支持多条规则多选（AND 组合扫描）。
 *
 * @param rules - 规则列表
 * @param selected - 当前勾选的规则 ID 数组
 * @param onSelect - 选中变更回调，传入全部勾选的 ID 数组
 * @param loading - 是否正在加载
 */
const RulePicker: FC<Props> = ({ rules, selected, onSelect, loading }) => {
  const basicRules = rules.filter(r => r.type !== 'template')
  const templateRules = rules.filter(r => r.type === 'template')

  const handleToggle = (ruleId: string) => {
    const next = selected.includes(ruleId)
      ? selected.filter(id => id !== ruleId)
      : [...selected, ruleId]
    onSelect(next)
  }

  const renderRuleItem = (rule: RuleMeta) => {
    const isChecked = selected.includes(rule.id)
    return (
      <label
        key={rule.id}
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
