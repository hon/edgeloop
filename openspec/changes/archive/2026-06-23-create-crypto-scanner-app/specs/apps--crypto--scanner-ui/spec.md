## ADDED Requirements

### Requirement: 市场选择（MarketSelector）

系统 SHALL 提供从一个或多个加密货币数据源中选择扫描目标市场的能力。MVP 阶段 MUST 仅提供 OKX 永续合约选项。

#### Scenario: 显示 OKX 市场选项
- **WHEN** 页面加载完成
- **THEN** 显示 OKX 永续合约按钮且默认选中

#### Scenario: 切换数据源
- **WHEN** 用户点击另一个数据源按钮
- **THEN** 选中状态切换到该数据源

---

### Requirement: 规则选择（RulePicker）

系统 SHALL 允许用户从已注册的扫描规则中选择一条规则执行扫描。

#### Scenario: 加载规则列表
- **WHEN** 页面加载
- **THEN** 通过 `GET /api/rules` 获取规则列表并展示
- **THEN** 默认选中第一条规则

#### Scenario: 加载中状态
- **WHEN** 规则列表正在加载
- **THEN** 显示"加载规则中..."提示

#### Scenario: 选择规则
- **WHEN** 用户点击某个规则
- **THEN** 该规则被选中（radio 样式高亮）

#### Scenario: 悬停查看说明
- **WHEN** 用户鼠标悬停在规则的 ⓘ 图标上
- **THEN** 显示该规则的详细描述（title 属性）

---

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

---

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

---

### Requirement: API 调用与自动重试（useApiCall + scan.ts）

前端 API 层 SHALL 提供 SSE 流式扫描和自动重试能力，MUST 对可重试错误（网络错误、5xx）进行指数退避重试。

#### Scenario: 成功扫描（SSE 流式）
- **WHEN** 调用 `scanAllStream()` 且服务端正常返回 SSE 流
- **THEN** 通过回调实时接收 progress、matched、complete 事件

#### Scenario: 网络错误自动重试
- **WHEN** 请求因网络故障失败
- **THEN** 自动重试最多 2 次（指数退避 200ms base）

#### Scenario: HTTP 500 自动重试
- **WHEN** 服务端返回 500
- **THEN** 自动重试最多 2 次

#### Scenario: HTTP 4xx 不重试
- **WHEN** 服务端返回 400/404 等客户端错误
- **THEN** 直接抛出错误，不重试

---

### Requirement: 构建与开发配置

crypto 应用 SHALL 可独立构建和开发，MUST 支持 Vite dev server 代理到 Scanner 后端服务。

#### Scenario: 本地开发
- **WHEN** 运行 `pnpm --filter @hon/edgeloop/crypto-ui dev`
- **THEN** Vite dev server 启动在端口 5174
- **THEN** `/api` 请求代理到 `localhost:3000`

#### Scenario: 生产构建
- **WHEN** 运行 `pnpm --filter @hon/edgeloop/crypto-ui build`
- **THEN** 构建产物输出到 `src/apps/crypto/web/dist-public/`
