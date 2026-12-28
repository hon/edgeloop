# 同步操作面板 UI

## Purpose

管理后台的同步操作页面前端规范，包含数据源选择、同步模式、数据种类、时间周期选择和触发同步等交互元素。

## Requirements

### Requirement: 同步操作面板包含数据源选择

同步操作面板 SHALL 提供一个数据源下拉菜单，列出所有可用的数据源。

数据源列表 SHALL 通过 `GET /api/v1/admin/sync/sources` 接口获取。

默认选中空值（"请选择数据源…"），提示用户先选择数据源。

#### Scenario: 页面加载时获取数据源列表

- **WHEN** 同步操作面板组件挂载
- **THEN** 系统调用 `fetchSyncSources` 获取数据源列表
- **THEN** 下拉菜单显示 "请选择数据源…" + OKX / TickFlow / Pytdx 三个选项

#### Scenario: 数据源列表为空

- **WHEN** 接口返回空列表
- **THEN** 下拉菜单仅显示 "暂无可用数据源" 禁用选项

### Requirement: 同步操作面板包含同步模式选择

同步操作面板 SHALL 提供一个同步模式下拉菜单，包含两个选项："增量同步" 和 "全量同步"。

默认值 SHALL 为 "增量同步"。

#### Scenario: 默认选中增量同步

- **WHEN** 页面加载完成
- **THEN** 同步模式下拉菜单显示并默认选中 "增量同步"

#### Scenario: 切换到全量同步

- **WHEN** 用户从下拉菜单中选择 "全量同步"
- **THEN** 当前选中模式变为 "全量同步"

### Requirement: 同步操作面板包含数据种类选择

同步操作面板 SHALL 提供一个数据种类下拉菜单。

当前仅显示 "K线数据" 一个选项，默认选中。

#### Scenario: 数据种类下拉只显示 K线数据

- **WHEN** 页面加载完成
- **THEN** 数据种类下拉菜单显示并默认选中 "K线数据"

### Requirement: 同步操作面板包含时间周期选择

同步操作面板 SHALL 提供一个时间周期下拉菜单，支持多选或单选。

时间周期选项 SHALL 根据选中的数据源，从同步配置文件 `sync.config.json` 中 `exchanges[exchange].intervals` 字段动态加载。

#### Scenario: 选择数据源后自动加载时间周期

- **WHEN** 用户选择数据源 "OKX"
- **THEN** 系统调用 `fetchSyncConfig` 获取配置
- **THEN** 从配置中提取 `exchanges.OKX.intervals` 作为时间周期选项
- **THEN** 时间周期下拉展示对应周期列表（如 `3m, 15m, 1h, 4h, 1D`）

#### Scenario: 未选择数据源时时间周期禁用

- **WHEN** 未选择数据源
- **THEN** 时间周期下拉处于禁用状态，显示 "请先选择数据源"

### Requirement: 点击"开始同步"按钮触发同步

同步操作面板 SHALL 提供一个"开始同步"按钮。

用户点击后，SHALL 调用 SSE 端点发起同步请求（参考 `apps--admin--sync-streaming-log` 和 `data-storage--sync-engine--sse-sync-run` 规范）。

按钮在同步执行期间 SHALL 禁用并显示 "同步中…"。

#### Scenario: 开始同步按钮状态

- **WHEN** 用户已选择数据源，点击 "开始同步"
- **THEN** 按钮变为禁用状态，文字变为 "同步中…"
- **THEN** 下方日志区块出现并开始接收实时日志

#### Scenario: 未选择数据源时按钮禁用

- **WHEN** 数据源下拉为空
- **THEN** "开始同步"按钮处于禁用状态
