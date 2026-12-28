

## Purpose

UI Kit 组件（MarketSelector/ScanButton/RulePicker/ScanResult）接入 shadcn 组件库。

## Requirements

### Requirement: MarketSelector 接入 shadcn Button

MarketSelector 从 BEM button 迁移到使用 shadcn Button(outline) 组件。

- 选项按钮使用 `<Button variant="outline">` 替代裸 `<button>`
- active 状态的按钮通过 cn() 设置 className: `bg-brand/15 text-brand border-brand`
- 容器使用 flex gap 保持水平排列
- 功能逻辑、Props 不变

#### Scenario: 渲染市场选项
- **WHEN** 渲染 MarketSelector
- **THEN** 选项以 outline 按钮渲染，当前选中项有 active 样式

#### Scenario: 选项切换
- **WHEN** 用户点击未选中的选项
- **THEN** 调用 onChange，新选项变为 active 样式

#### Scenario: disabled 状态
- **WHEN** MarketSelector 的 disabled 为 true
- **THEN** 所有按钮 disabled，不可点击

### Requirement: ScanButton 接入 shadcn Button + LABELS

ScanButton 从裸 button 迁移到 shadcn Button(default) 组件。

- 使用 `<Button className="w-full ...">` 替代裸 button
- gradient 背景通过 className 保留 (bg-gradient-to-r from-[var(--brand-500)] to-[#6366f1])
- disabled 态和 loading 态使用 Button 原生支持
- UI 文字提取到文件级 LABELS 常量

#### Scenario: idle 状态
- **WHEN** 渲染 `<ScanButton scanning={false}>`
- **THEN** 显示 LABELS 中的 idle 文字，按钮可点击

#### Scenario: scanning 状态
- **WHEN** 渲染 `<ScanButton scanning={true}>`
- **THEN** 显示"扫描中..."文字，按钮 disabled

#### Scenario: auto retry 状态
- **WHEN** 渲染 `<ScanButton scanning={true} autoRetrying={true} retryAttempt={1} maxRetries={3}>`
- **THEN** 显示"重试中 (1/3)"文字，按钮 disabled

### Requirement: RulePicker 接入 shadcn Card + Checkbox + Input + LABELS

RulePicker 从 div + native checkbox 迁移到 shadcn Card/Checkbox/Input 组件。

- 规则列表用 Card 包裹替代 div.rule-list
- 每条规则用 Card 或 flex row 包裹，checkbox 用 shared-ui Checkbox
- 参数输入：param-input 用 shared-ui Input(number)，param-select 用 native select（暂不改）
- 参数 checkbox 用 shared-ui Checkbox
- UI 文字提取到文件级 LABELS 常量

#### Scenario: 渲染规则列表
- **WHEN** 渲染 RulePicker 并传入规则列表
- **THEN** 每条规则以 Card 样式渲染，包含 Checkbox 和规则名称

#### Scenario: 选中/取消规则
- **WHEN** 用户点击规则的 Checkbox
- **THEN** 调用 onSelect 传递更新后的选中列表

#### Scenario: 参数输入
- **WHEN** 用户选中带参数的规则
- **THEN** 规则下方展开参数输入面板，包含 Input(number) 或 Select

#### Scenario: loading 状态
- **WHEN** 渲染 `<RulePicker loading={true}>`
- **THEN** 显示 loading 文字（来自 LABELS）

#### Scenario: 空规则列表
- **WHEN** 渲染 `<RulePicker rules={[]}>`
- **THEN** 显示空状态文字（来自 LABELS）

### Requirement: ScanResult 接入 shadcn Card + Badge + Button + LABELS

ScanResult 从 div + span 迁移到 shadcn Card/Badge/Button 组件。

- 错误面板使用 Card + destructive variant
- 进度条保持 div-based（不引入 shadcn Progress）
- 匹配结果列表用 Card 包裹每个 result-item
- evidence-tag 用 Badge(variant="secondary") 替代 span
- 分页控件保持现有实现
- 空结果和完成状态文本提取到 LABELS

#### Scenario: 显示错误
- **WHEN** 渲染 `<ScanResult error="超时">`
- **THEN** 错误信息以 destructive Card 渲染，含"重试"按钮

#### Scenario: 显示扫描进度
- **WHEN** 渲染 `<ScanResult scanning={true} total={100} scanned={50}>`
- **THEN** 显示进度条和"已扫描 50/100，匹配 0 个"

#### Scenario: 显示匹配结果
- **WHEN** 渲染 `<ScanResult matched={[...]}>`
- **THEN** 匹配项以 Card 列表渲染，evidence 以 Badge 标签渲染

#### Scenario: 分页
- **WHEN** 匹配项超过 pageSize
- **THEN** 渲染分页控件，支持翻页

#### Scenario: 扫描完成无线索
- **WHEN** 渲染 `<ScanResult scanCompleted={true} matched={[]}>`
- **THEN** 显示"扫描完成，没有匹配标的"
