import type { FC } from 'react'
import type { RuleMeta } from '../types'

interface Props {
  rules: RuleMeta[]
  selected: string
  onSelect: (ruleId: string) => void
  loading: boolean
}

/**
 * 规则选择器组件，从规则列表中单选一条。
 *
 * @param rules - 规则列表
 * @param selected - 当前选中的规则 ID
 * @param onSelect - 选中回调
 * @param loading - 是否正在加载
 */
const RulePicker: FC<Props> = ({ rules, selected, onSelect, loading }) => {
  const basicRules = rules.filter(r => r.type !== 'template')
  const templateRules = rules.filter(r => r.type === 'template')

  const renderRuleItem = (rule: RuleMeta) => (
    <label
      key={rule.id}
      className={`rule-item ${selected === rule.id ? 'selected' : ''}`}
      title={rule.description}
    >
      <input
        type="radio"
        name="rule"
        value={rule.id}
        checked={selected === rule.id}
        onChange={() => onSelect(rule.id)}
      />
      <span className="rule-name">{rule.name}</span>
      <span className="rule-info" title={rule.description}>ⓘ</span>
    </label>
  )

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
          <span className="label-hint">（单选·悬停查看说明）</span>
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
            <span className="label-hint">（单选·悬停查看说明）</span>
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
