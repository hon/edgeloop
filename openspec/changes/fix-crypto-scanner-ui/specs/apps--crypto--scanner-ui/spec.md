## ADDED Requirements

### Requirement: 路由支持
Scanner 页面 SHALL 挂在 `/scanner` 路径下，首页 SHALL 重定向到 `/scanner` 或显示占位内容。

#### Scenario: 访问 /scanner
- **WHEN** 用户访问 `/scanner`
- **THEN** 显示 Scanner 页面（MarketSelector 已移除的简化版）

#### Scenario: 访问首页
- **WHEN** 用户访问 `/`
- **THEN** 重定向到 `/scanner`（或显示占位首页）

## MODIFIED Requirements

### Requirement: 市场选择
系统 SHALL 仅支持 OKX 永续合约作为数据源，无需用户手动选择交易所。

#### Scenario: 页面加载
- **WHEN** 页面加载完成
- **THEN** 直接使用 OKX 数据源，不显示交易所选择器

### Requirement: 扫描触发（ScanButton）

系统 SHALL 在用户点击扫描按钮时触发全市场扫描，按钮状态 MUST 反映当前扫描进度。

#### Scenario: 可扫描状态
- **WHEN** 已选择规则，未在扫描中
- **THEN** 按钮显示"开始扫描"且可点击

#### Scenario: 不可扫描状态
- **WHEN** 未选择任何规则
- **THEN** 按钮置灰不可点击

#### Scenario: 扫描中状态
- **WHEN** 扫描正在进行
- **THEN** 按钮显示"扫描中..."且不可点击

#### Scenario: 自动重试状态
- **WHEN** 扫描遇到可重试错误正在自动重试
- **THEN** 按钮显示"重试中 (N/M)"且不可点击

### Requirement: 扫描进度与结果展示（ScanResult）

系统 SHALL 实时展示扫描进度和匹配结果，MUST 支持错误展示和手动重试。

#### Scenario: 扫描进度更新
- **WHEN** 扫描进行中，SSE 推送 progress 事件
- **THEN** 显示进度条和"已扫描 N/M，匹配 K 个"文本

#### Scenario: 匹配结果实时展示
- **WHEN** SSE 推送 matched 事件
- **THEN** 匹配的标的立即显示在结果列表中

#### Scenario: 扫描完成
- **WHEN** SSE 推送 complete 事件
- **THEN** 进度条消失，显示最终匹配结果列表

#### Scenario: 扫描错误展示
- **WHEN** 扫描失败或 SSE 推送 error 事件
- **THEN** 显示错误信息和手动重试按钮

#### Scenario: 手动重试
- **WHEN** 用户点击重试按钮
- **THEN** 重置状态并重新执行扫描
