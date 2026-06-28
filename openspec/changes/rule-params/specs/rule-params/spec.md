## ADDED Requirements

### Requirement: Rule 参数元数据定义

`Rule` 接口 SHALL 新增 `paramsSchema?: ParamDef[]` 字段，描述规则可调参数的 key、label、type、default 及约束。

`ParamDef` 类型 SHALL 包含以下字段：
- `key: string` — 参数键名
- `label: string` — 显示标签
- `type: 'number' | 'select'` — UI 控件类型
- `default: number | string` — 默认值
- `min?: number` — 数值最小值
- `max?: number` — 数值最大值
- `step?: number` — 数值步进
- `options?: { value: string; label: string }[]` — select 选项列表

#### Scenario: RSI 规则参数定义

- **WHEN** 查看 `rsi-oversold` 规则的 paramsSchema
- **THEN** 包含 `{ key: 'period', label: 'RSI 周期', type: 'number', default: 14, min: 2, max: 100 }`
- **THEN** 包含 `{ key: 'threshold', label: '超卖阈值', type: 'number', default: 30, min: 1, max: 100 }`

#### Scenario: 无参数规则

- **WHEN** 规则无可调参数
- **THEN** `paramsSchema` 为 `undefined` 或空数组，前端不显示参数面板

### Requirement: /api/rules 返回 paramsSchema

crypto-server 和 a-shares-server 的 `GET /api/rules` 端点 SHALL 在每条规则响应中返回 `paramsSchema` 字段。

#### Scenario: crypto-server 规则列表

- **WHEN** 请求 `GET http://localhost:3002/api/rules`
- **THEN** 返回的每条规则对象包含 `paramsSchema` 字段（如存在）

### Requirement: RulePicker 参数面板

RulePicker 组件 SHALL 在每条选中规则的下方展开参数输入面板。

#### Scenario: 未选中规则不显示参数

- **WHEN** 规则未被勾选
- **THEN** 仅显示规则名和信息图标，不显示参数面板

#### Scenario: 选中规则显示参数

- **WHEN** 用户勾选一条有 paramsSchema 的规则
- **THEN** 规则名下方展开参数面板，显示所有参数控件（按 paramsSchema 渲染）
- **THEN** 每个参数控件初始值为 paramsSchema 中声明的 default

#### Scenario: 无参数规则

- **WHEN** 规则无 paramsSchema
- **THEN** 选中后不展开参数面板

#### Scenario: number 类型参数

- **WHEN** paramsSchema 中 type 为 'number'
- **THEN** 渲染 `<input type="number">`，min/max/step 属性按 schema 设置

#### Scenario: select 类型参数

- **WHEN** paramsSchema 中 type 为 'select'
- **THEN** 渲染 `<select>` 下拉框，选项来自 paramsSchema.options

### Requirement: ScannerPage 参数状态管理

ScannerPage / App SHALL 维护 `ruleParams: Record<string, Record<string, unknown>>` 状态，记录每条选中规则的当前参数值。

#### Scenario: 参数变更影响扫描请求

- **WHEN** 用户修改 RSI 的 period 为 20 并扫描
- **THEN** `scanAllStream` 请求体中 RSI 规则的 `params` 为 `{ period: 20, threshold: 30 }`

#### Scenario: 取消选中清除参数

- **WHEN** 用户取消勾选某条规则
- **THEN** 该规则的参数从 `ruleParams` 中移除，下次重新选中时恢复默认值
