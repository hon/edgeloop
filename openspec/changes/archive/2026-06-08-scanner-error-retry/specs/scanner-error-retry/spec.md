## ADDED Requirements

### Requirement: API 层自动重试
系统 SHALL 对可重试的 API 调用错误进行自动指数退避重试。
可重试错误包括：网络错误（TypeError）和 HTTP 5xx 服务器错误。
不可重试错误包括：HTTP 4xx 客户端错误和其他异常。
重试次数和基础延迟 SHALL 可通过 `RetryOptions` 配置。

#### Scenario: 网络错误后重试成功
- **WHEN** `fetchRules()` 首次调用因网络错误（TypeError）失败
- **THEN** 系统自动等待 `baseDelay * 2^0` 毫秒后重试
- **AND** 重试成功后返回正确的规则列表

#### Scenario: 5xx 后重试成功
- **WHEN** `handleFetch` 收到 502 响应
- **THEN** 系统自动重试，重试成功时返回正常结果

#### Scenario: 4xx 不重试
- **WHEN** `handleFetch` 收到 400 响应
- **THEN** 系统不自动重试，直接抛出错误

#### Scenario: 重试耗尽后抛出
- **WHEN** 连续 `maxRetries` 次可重试错误
- **THEN** 系统停止重试，抛出最后一次错误

#### Scenario: 可配置最大重试次数
- **WHEN** 调用者指定 `maxRetries: 3`
- **THEN** 系统最多自动重试 3 次

### Requirement: SSE 流连接阶段重试
`scanAllStream` SHALL 仅在 HTTP 连接建立阶段使用 `withRetry`，SSE 流建立后不自动重试。

#### Scenario: 连接阶段 5xx 自动重试后成功接收 SSE
- **WHEN** `scanAllStream` 首次请求返回 502
- **THEN** 系统自动重试请求
- **AND** 第二次请求成功建立 SSE 连接后正常接收事件

### Requirement: useApiCall 状态管理
系统 SHALL 提供 `useApiCall` hook 管理 API 调用的全生命周期状态，包括 loading、auto-retrying、manual-retry 和 success。

#### Scenario: 初始状态为 idle
- **WHEN** hook 初始化后
- **THEN** `state` 为 `{ loading: false, error: null, data: null, autoRetrying: false, needsManualRetry: false }`

#### Scenario: 调用 execute 后进入 loading
- **WHEN** 调用 `execute()`
- **THEN** `state.loading` 为 true
- **AND** `state.autoRetrying` 为 false

#### Scenario: 可重试失败后进入 autoRetrying
- **WHEN** fetcher 抛出可重试错误
- **AND** 未达到 `maxRetries`
- **THEN** `state.autoRetrying` 为 true
- **AND** `state.retryAttempt` 递增

#### Scenario: 重试耗尽后 needsManualRetry
- **WHEN** fetcher 持续失败直至自动重试耗尽
- **THEN** `state.needsManualRetry` 为 true
- **AND** `state.loading` 为 false

#### Scenario: 手动重试为 fresh start
- **WHEN** 用户点击手动重试按钮（调用 `execute()`）
- **THEN** 状态重置为 `loading: true`
- **AND** `retryAttempt` 重置为 0
- **AND** 重试失败后重新获得完整自动重试能力

#### Scenario: reset 回到初始状态
- **WHEN** 调用 `reset()`
- **THEN** 所有状态回到初始值

### Requirement: UI 重试交互
系统 SHALL 在错误态中提供可视化重试交互：自动重试阶段显示进度，自动重试耗尽后显示手动重试按钮。

#### Scenario: 自动重试时显示进度
- **WHEN** `scanApi.state.autoRetrying` 为 true
- **THEN** ScanButton 显示 "⏳ 重试中 (x/y)" 且 disabled
- **AND** ScanResult 进度条区域显示 "⏳ 重试中 (x/y)..."

#### Scenario: 自动重试耗尽后显示重试按钮
- **WHEN** `state.needsManualRetry` 为 true
- **THEN** ScanResult 的错误消息下方显示 "🔄 重试" 按钮
- **AND** 点击按钮后重新执行扫描

#### Scenario: 规则加载失败后显示重试按钮
- **WHEN** `rulesApi.state.error` 不为 null
- **AND** `rulesApi.state.needsManualRetry` 为 true
- **THEN** App 在规则选择器下方显示错误消息和 "🔄 重试" 按钮
