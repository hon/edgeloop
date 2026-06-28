# 多规则组合扫描（AND 逻辑）

## ADDED Requirements

### Requirement: 多规则组合扫描（AND 逻辑）

Scanner 页面 SHALL 允许用户同时选择多条规则进行 AND 组合扫描。所有被选中的规则对同一标的评估时，SHALL 全部通过才算该标的命中。

#### Scenario: 多选规则并扫描

- **WHEN** 用户在 RulePicker 中勾选多条规则（如 RSI + MACD），并点击扫描
- **THEN** 系统向后端发送包含所有已选规则的 `rules: [{ type: 'rsi' }, { type: 'macd' }]` 请求
- **THEN** 后端 Runner 对每个标的执行 AND 评估，仅全部规则通过的标的出现在匹配列表中

#### Scenario: 单规则扫描（兼容）

- **WHEN** 用户仅勾选一条规则并扫描
- **THEN** 行为与改版前单规则扫描完全一致

#### Scenario: 未选任何规则

- **WHEN** 用户取消所有规则勾选
- **THEN** 扫描按钮 SHALL 处于禁用状态

#### Scenario: 默认选中首条规则

- **WHEN** 规则列表加载完成且尚未手动选择
- **THEN** 系统 SHALL 默认勾选列表中的第一条规则

### Requirement: scanAllStream 支持多规则

API 层 `scanAllStream` 函数的参数 SHALL 从 `ruleType: string` 改为 `ruleTypes: string[]`，请求体 SHALL 构造为 `rules: ruleTypes.map(t => ({ type: t, params: {} }))`。

#### Scenario: 构造多规则请求体

- **WHEN** 传入 `ruleTypes: ['rsi', 'macd']`
- **THEN** 发出的 POST 请求体 `rules` 字段为 `[{ type: 'rsi', params: {} }, { type: 'macd', params: {} }]`

#### Scenario: 构造单规则请求体

- **WHEN** 传入 `ruleTypes: ['volume_spike']`
- **THEN** 发出的 POST 请求体 `rules` 字段为 `[{ type: 'volume_spike', params: {} }]`
