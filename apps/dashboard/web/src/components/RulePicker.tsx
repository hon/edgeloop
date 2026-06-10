import type { FC } from 'react'
import type { RuleMeta } from '../types'

interface Props {
  rules: RuleMeta[]
  selected: string
  onSelect: (ruleId: string) => void
  loading: boolean
}

const RulePicker: FC<Props> = ({ rules, selected, onSelect, loading }) => (
  <div className="rule-picker">
    <label className="section-label">
      扫描规则
      <span className="label-hint">（单选·悬停查看说明）</span>
    </label>
    {loading ? (
      <p className="loading-text">加载规则中...</p>
    ) : (
      <div className="rule-list">
        {rules.map((rule) => (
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
        ))}
      </div>
    )}
  </div>
)

export default RulePicker
