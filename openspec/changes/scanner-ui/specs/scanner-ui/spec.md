## ADDED Requirements

### Requirement: 全市场扫描 API
系统 SHALL 提供 `POST /api/scan-all` 端点，扫描数据源下全部可交易标的。
`from` 默认值 SHALL 为 90 天前，`interval` 默认值 SHALL 为 `'1d'`。

#### Scenario: 有数据源时返回匹配结果
- **WHEN** 用户发送 `POST /api/scan-all` 请求，且数据源已连接
- **THEN** 返回 `200` 状态码及 `{ matched: MatchedSymbol[] }`

#### Scenario: 无数据源时返回 503
- **WHEN** 用户发送 `POST /api/scan-all` 请求，且数据源未连接
- **THEN** 返回 `503` 状态码及错误信息

#### Scenario: 请求缺少 rules 字段
- **WHEN** 用户发送 `POST /api/scan-all` 请求，但不包含 `rules` 字段
- **THEN** 返回 `400` 状态码及错误信息

### Requirement: 规则元数据 API
系统 SHALL 提供 `GET /api/rules` 端点，返回已注册规则列表。
每条记录 SHALL 包含 `id`、`name`、`description` 三个字段。

#### Scenario: 成功获取规则列表
- **WHEN** 用户请求 `GET /api/rules`
- **THEN** 返回 `200` 状态码及 JSON 数组，每个元素包含 `id`、`name`、`description`

### Requirement: 市场选择
前端 SHALL 提供两个市场选项：A股（TickFlow）和 OKX 永续合约。
用户 SHOULD 通过点击按钮切换当前市场。

#### Scenario: 默认选中 A 股
- **WHEN** 页面加载完成
- **THEN** 市场选择区域中"A股"按钮处于激活状态

#### Scenario: 切换市场
- **WHEN** 用户点击"OKX 永续合约"按钮
- **THEN** 该按钮变为激活状态，"A股"按钮变为非激活状态

### Requirement: 规则选择
前端 SHALL 以列表形式展示所有规则。
每条规则 SHALL 显示名称，鼠标悬停时 SHALL 显示规则描述。
用户 SHOULD 通过单选按钮选择一条规则。

#### Scenario: 页面加载时自动选中第一个规则
- **WHEN** 规则列表加载完成
- **THEN** 第一条规则处于选中状态

#### Scenario: 悬停显示规则说明
- **WHEN** 用户将鼠标悬停在规则项的 ⓘ 图标上
- **THEN** 显示该规则的详细描述（title 属性）

#### Scenario: 切换选中规则
- **WHEN** 用户点击另一条规则
- **THEN** 该规则变为选中状态，原选中的规则取消选中

### Requirement: 扫描触发
前端 SHALL 提供"开始扫描"按钮。
用户选中规则后 SHOULD 可点击该按钮触发全市场扫描。
扫描期间按钮 SHALL 显示加载状态并禁用重复点击。

#### Scenario: 未选规则时按钮禁用
- **WHEN** 页面加载完成且尚未选择规则
- **THEN** "开始扫描"按钮处于禁用状态

#### Scenario: 扫描中显示加载
- **WHEN** 用户点击"开始扫描"后
- **THEN** 按钮文字变为"⏳ 扫描中..."且按钮被禁用

### Requirement: 结果展示
前端 SHALL 在扫描完成后展示匹配标的列表。
每条记录 SHALL 显示标的代号、名称和匹配摘要（evidence）。

#### Scenario: 有匹配结果
- **WHEN** 扫描完成且返回匹配结果
- **THEN** 显示匹配数量（如"扫描结果（3 个匹配）"）和标的列表

#### Scenario: 扫描出错
- **WHEN** 扫描过程中发生错误
- **THEN** 显示错误信息，以红色背景提示用户

### Requirement: 静态文件托管
Fastify SHALL 在生产模式下通过 `@fastify/static` 托管前端构建产物。
前端构建输出目录 SHALL 为 `apps/scanner/dist-public/`。

#### Scenario: 前端文件可访问
- **WHEN** 访问 Fastify 根路径 `/`
- **THEN** 返回前端 SPA 的 `index.html`
