## ADDED Requirements

### Requirement: 共享 Hook — useApiCall

共享包 SHALL 提供 `useApiCall` hook，封装异步 API 调用的 loading、error、autoRetry、manualRetry 状态机。

#### Scenario: 加载中状态
- **WHEN** 组件调用 `useApiCall(fetcher)` 且 fetcher 正在执行
- **THEN** 返回 `{ loading: true, error: null, data: null }`

#### Scenario: 成功响应
- **WHEN** fetcher 成功返回数据
- **THEN** 返回 `{ loading: false, error: null, data: <response> }`

#### Scenario: 失败与手动重试
- **WHEN** fetcher 抛出异常
- **THEN** 返回 `{ loading: false, error: <error>, data: null }`，且提供 `manualRetry()` 函数重新执行 fetcher

#### Scenario: 自动重试
- **WHEN** `config.autoRetry` 为 `true` 且第一次调用失败
- **THEN** 自动重试（指数退避），期间 `loading` 保持 `true`

### Requirement: 共享工具 — withRetry

共享包 SHALL 提供 `withRetry` 函数，使用指数退避策略重试异步操作。

#### Scenario: 成功无需重试
- **WHEN** `fn()` 第一次调用即成功
- **THEN** 直接返回 `fn()` 的结果，不触发重试

#### Scenario: 失败后重试
- **WHEN** `fn()` 连续失败 `n` 次（n < maxRetries）
- **THEN** 每次重试间隔递增，第 `n+1` 次成功时返回结果

#### Scenario: 超过最大重试次数
- **WHEN** `fn()` 连续失败超过 `maxRetries` 次
- **THEN** 抛出最后一次的异常

### Requirement: 共享组件 — MarketSelector

共享包 SHALL 提供 `MarketSelector` 组件，用于选择数据源或交易所。

#### Scenario: 渲染选项
- **WHEN** 传入 `options: [{value: 'a', label: 'A'}]`
- **THEN** 渲染对应数量的选项按钮，当前选中项高亮

#### Scenario: 选择交互
- **WHEN** 用户点击未选中的选项
- **THEN** 调用 `onChange(value)` 回调

#### Scenario: 禁用状态
- **WHEN** 传入 `disabled: true`
- **THEN** 组件不可交互

### Requirement: 共享组件 — RulePicker

共享包 SHALL 提供 `RulePicker` 组件，用于从规则列表中选择一条或多条规则进行 AND 组合扫描。

#### Scenario: 加载状态
- **WHEN** 传入 `loading: true`
- **THEN** 显示加载提示，不可选择

#### Scenario: 选择规则
- **WHEN** 用户点击某条规则
- **THEN** 该规则的选中状态切换（勾选/取消），调用 `onSelect(selectedIds[])` 回调，传入所有当前勾选的规则 ID 数组

#### Scenario: 空列表
- **WHEN** 传入空数组
- **THEN** 显示"暂无可用规则"提示

#### Scenario: 多选
- **WHEN** 用户依次点击两条规则
- **THEN** 两条规则同时处于勾选状态，`onSelect` 回调传入包含两个 ID 的数组

#### Scenario: 取消选择
- **WHEN** 用户点击已勾选的规则
- **THEN** 该规则取消勾选，`onSelect` 回调传入剩余已勾选的 ID 数组

### Requirement: 共享组件 — ScanButton

共享包 SHALL 提供 `ScanButton` 组件，触发扫描操作并显示状态。

#### Scenario: 就绪状态
- **WHEN** `scanning === false` 且未禁用
- **THEN** 渲染可点击的按钮，文本显示"开始扫描"

#### Scenario: 扫描中
- **WHEN** `scanning === true`
- **THEN** 按钮禁用，显示扫描动画或进度文本

#### Scenario: 禁用状态
- **WHEN** 传入 `disabled: true`
- **THEN** 按钮不可点击

### Requirement: 共享组件 — ScanResult

共享包 SHALL 提供 `ScanResult` 组件，展示扫描结果列表。

#### Scenario: 有匹配结果
- **WHEN** 传入 `results: [{symbol, name, evidences}]`
- **THEN** 渲染每个结果条目，显示 symbol、name 和 evidence 标签

#### Scenario: 空结果
- **WHEN** 传入空数组
- **THEN** 显示"无匹配结果"提示

#### Scenario: 错误状态
- **WHEN** 传入 `error: <error message>`
- **THEN** 显示错误提示和重试按钮（若提供 `onRetry` 回调）
